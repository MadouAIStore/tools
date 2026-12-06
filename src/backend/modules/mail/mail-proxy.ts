import net from 'node:net'
import tls from 'node:tls'

import { SocksClient } from 'socks'

export interface ProxyConfig {
  enabled: boolean
  host: string
  port: number
  username: string
  password: string
}

/** imapflow 的 proxy 参数：socks5://用户名:密码@主机:端口（域名交给代理解析）；没开代理时为 undefined */
export function proxyUrl(proxy: ProxyConfig): string | undefined {
  if (!proxy.enabled || !proxy.host) return undefined
  const host = net.isIPv6(proxy.host) ? `[${proxy.host}]` : proxy.host
  const auth = proxy.username ? `${encodeURIComponent(proxy.username)}:${encodeURIComponent(proxy.password)}@` : ''
  return `socks5://${auth}${host}:${proxy.port}`
}

const PROBE_TIMEOUT = 15_000

/**
 * 经代理连一次 IMAP 服务器，收到问候语（* OK）为止：代理能用、能连到邮箱服务器，并且 TLS 正常。
 * 不登录，返回用时（毫秒）
 */
export async function probeImap(proxy: ProxyConfig, target: { host: string; port: number }): Promise<number> {
  const started = Date.now()
  const { socket } = await SocksClient.createConnection({
    proxy: { host: proxy.host, port: proxy.port, type: 5, userId: proxy.username || undefined, password: proxy.password || undefined },
    command: 'connect',
    destination: target,
    timeout: PROBE_TIMEOUT,
  })
  return new Promise<number>((resolve, reject) => {
    const secure = tls.connect({ socket, servername: target.host })
    const timer = setTimeout(() => done(new Error(`${PROBE_TIMEOUT / 1000} 秒内没有收到 ${target.host} 的响应`)), PROBE_TIMEOUT)
    let buffer = ''
    function done(error?: Error) {
      clearTimeout(timer)
      secure.destroy()
      socket.destroy()
      if (error) reject(error)
      else resolve(Date.now() - started)
    }
    secure.on('error', error => done(error))
    secure.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('latin1')
      if (!buffer.includes('\n')) return
      done(/^\* (OK|PREAUTH)\b/i.test(buffer) ? undefined : new Error(`服务器的响应不是 IMAP：${buffer.slice(0, 60)}`))
    })
  })
}
