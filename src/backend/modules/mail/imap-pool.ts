import { ImapFlow } from 'imapflow'

import { sha256 } from '~/app/shared/random.ts'

export interface ImapLogin {
  host: string
  port: number
  user: string
  pass: string
  /** socks5://… 代理；为空时直连 */
  proxy?: string
}

/** 空闲连接保留时间：买家连着刷新时直接复用，省掉 TLS 握手与登录（经代理时要 2–3 秒） */
const IDLE_TIMEOUT = 60_000
/** 每个账号最多同时保持的连接数（Gmail 上限 15；买家刷新本来就是一次一次的） */
const MAX_PER_ACCOUNT = 2

interface Entry {
  client: ImapFlow
  busy: boolean
  timer?: ReturnType<typeof setTimeout>
}

interface Pool {
  entries: Set<Entry>
  /** 正在建立中的连接数 */
  pending: number
  /** 连接都在忙时排队的请求；拿到 null 表示自己去建连接 */
  waiters: Array<(entry: Entry | null) => void>
}

const pools = new Map<string, Pool>()

/** 密码与代理也参与计算：改了密码、换了代理都不复用旧连接 */
function keyOf(login: ImapLogin) {
  return sha256(JSON.stringify([login.host, login.port, login.user.toLowerCase(), login.pass, login.proxy ?? '']))
}

function poolOf(key: string) {
  let pool = pools.get(key)
  if (!pool) {
    pool = { entries: new Set(), pending: 0, waiters: [] }
    pools.set(key, pool)
  }
  return pool
}

function remove(key: string, pool: Pool, entry: Entry) {
  clearTimeout(entry.timer)
  pool.entries.delete(entry)
  if (!pool.entries.size && !pool.pending && !pool.waiters.length) pools.delete(key)
}

async function connect(login: ImapLogin) {
  const client = new ImapFlow({
    host: login.host,
    port: login.port,
    secure: true,
    auth: { user: login.user, pass: login.pass },
    proxy: login.proxy || undefined,
    logger: false,
    // 连接由这里管理，不需要自动 IDLE
    disableAutoIdle: true,
    connectionTimeout: 20_000,
    greetingTimeout: 16_000,
    socketTimeout: 60_000,
  })
  // 连接层的异步错误不要变成未捕获的异常（出错的连接 usable 为 false，归还时丢掉）
  client.on('error', () => {})
  await client.connect()
  return client
}

async function acquire(key: string, login: ImapLogin): Promise<{ pool: Pool; entry: Entry }> {
  let pool = poolOf(key)
  for (const entry of pool.entries) {
    if (entry.busy) continue
    if (!entry.client.usable) {
      remove(key, pool, entry)
      continue
    }
    clearTimeout(entry.timer)
    entry.busy = true
    return { pool, entry }
  }

  if (pool.entries.size + pool.pending >= MAX_PER_ACCOUNT) {
    const waiting = pool
    const handed = await new Promise<Entry | null>(resolve => waiting.waiters.push(resolve))
    if (handed) return { pool, entry: handed }
    // 前面的人建连失败、池可能已经清掉了：重新取
    pool = poolOf(key)
  }

  pool.pending++
  try {
    const client = await connect(login)
    const entry: Entry = { client, busy: true }
    pool.entries.add(entry)
    const owner = pool
    client.once('close', () => remove(key, owner, entry))
    return { pool, entry }
  } catch (error) {
    // 建连失败时让一个排队的请求自己去建
    pool.waiters.shift()?.(null)
    throw error
  } finally {
    pool.pending--
    if (!pool.entries.size && !pool.pending && !pool.waiters.length) pools.delete(key)
  }
}

function release(key: string, pool: Pool, entry: Entry) {
  if (!entry.client.usable) {
    remove(key, pool, entry)
    entry.client.close()
    pool.waiters.shift()?.(null)
    return
  }
  const waiter = pool.waiters.shift()
  if (waiter) return waiter(entry)
  entry.busy = false
  entry.timer = setTimeout(() => {
    remove(key, pool, entry)
    entry.client.logout().catch(() => entry.client.close())
  }, IDLE_TIMEOUT)
  // 空闲的连接不拦着进程退出
  entry.timer.unref?.()
}

/** 从连接池取一个已登录的 IMAP 连接执行 fn；连接层的错误原样抛出，由调用方转成说明 */
export async function withImap<T>(login: ImapLogin, fn: (client: ImapFlow) => Promise<T>): Promise<T> {
  const key = keyOf(login)
  const { pool, entry } = await acquire(key, login)
  try {
    return await fn(entry.client)
  } finally {
    release(key, pool, entry)
  }
}

/** 应用关闭时登出全部连接（AppProvider 的 shutdown） */
export async function closeAllImap() {
  const entries = [...pools.values()].flatMap(pool => [...pool.entries])
  pools.clear()
  await Promise.allSettled(
    entries.map(entry => {
      clearTimeout(entry.timer)
      return entry.client.logout().catch(() => entry.client.close())
    }),
  )
}
