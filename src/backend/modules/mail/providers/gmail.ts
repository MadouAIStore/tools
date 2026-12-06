import type { ImapFlow } from 'imapflow'

import { withImap } from '../imap-pool.ts'
import { readBox } from '../imap-read.ts'
import type { MailAccount } from '../mail-account.ts'
import { MailFetchError, newestFirst } from '../mail-message.ts'
import type { MailBox, MailMessage } from '../mail-message.ts'

export { bodyParts, formatDate } from '../imap-read.ts'

/** 服务器固定：买家只能给账号，不能指定连到哪（否则商城接口能被拿来探测任意主机） */
export const GMAIL_IMAP = { host: 'imap.gmail.com', port: 993 }

interface ImapErrorLike {
  authenticationFailed?: boolean
  code?: string
  message?: string
  responseText?: string
  serverResponseCode?: string
}

const PROXY_CODES = new Set(['ProxyError', 'EPROXY', 'UnsupportedProxyAddress', 'ERR_INVALID_URL'])
const TIMEOUT_CODES = new Set(['CONNECT_TIMEOUT', 'GREETING_TIMEOUT', 'ETIMEOUT', 'ETIMEDOUT'])

/** imapflow 的错误换成管理员、买家看得懂的说明 */
export function gmailError(error: unknown): MailFetchError {
  const err = (error ?? {}) as ImapErrorLike
  const detail = err.responseText || err.message || String(error)
  if (err.authenticationFailed) return new MailFetchError('Gmail 登录失败：请使用应用专用密码（16 位字母），并确认账号开启了 IMAP')
  if (err.code && PROXY_CODES.has(err.code)) return new MailFetchError(`代理连接失败（${detail}）`)
  if (err.code && TIMEOUT_CODES.has(err.code)) return new MailFetchError('连接 Gmail 超时：请检查网络或代理')
  return new MailFetchError(`连不上 Gmail（${detail}）`)
}

/** 收件箱与垃圾箱（垃圾箱的名字随界面语言变：[Gmail]/Spam、[Gmail]/垃圾邮件，按 special-use 找） */
async function readGmail(client: ImapFlow, boxes: readonly MailBox[], top: number) {
  const messages: MailMessage[] = []
  for (const box of boxes) {
    const path = box === 'inbox' ? 'INBOX' : (await client.list()).find(item => item.specialUse === '\\Junk')?.path
    if (path) messages.push(...(await readBox(client, path, box, top, 'gmail')))
  }
  return newestFirst(messages)
}

/** Gmail：经 IMAP（可以走 SOCKS5 代理）取收件箱与垃圾箱最近的邮件 */
export async function fetchGmail(config: { num: number; proxy?: string }, account: MailAccount) {
  try {
    return await withImap({ ...GMAIL_IMAP, user: account.email, pass: account.appPassword, proxy: config.proxy }, client =>
      readGmail(client, ['inbox', 'junk'], config.num),
    )
  } catch (error) {
    if (error instanceof MailFetchError) throw error
    throw gmailError(error)
  }
}

// ---- Gmail 取件（工具页）----

/** 取件失败的种类：前端按它给出说明与怎么办（说明的中文在 GmailPickupService 里） */
export type GmailFailure =
  | 'auth_failed'
  | 'app_password_required'
  | 'web_login_required'
  | 'imap_disabled'
  | 'too_many_connections'
  | 'proxy'
  | 'timeout'
  | 'network'
  | 'gmail'

export class GmailPickupError extends MailFetchError {
  override name = 'GmailPickupError'
  readonly failure: GmailFailure
  /** Gmail（或代理、网络）给的原话，排查用 */
  readonly detail: string

  constructor(failure: GmailFailure, detail = '') {
    super(detail || failure)
    this.failure = failure
    this.detail = detail
  }
}

/** Gmail 的说明后面常跟一个帮助链接与 (Failure)，只留前面那句 */
function gmailDetail(text: string) {
  return text
    .replace(/\s*\(Failure\)\s*$/i, '')
    .replace(/^\[[A-Z-]+\]\s*/, '')
    .trim()
    .slice(0, 300)
}

/**
 * imapflow 的错误分类（纯函数，测试直接调用）。Gmail 登录被拒时的几种原话：
 * - [AUTHENTICATIONFAILED] Invalid credentials：应用专用密码不对、被撤销，或账号改过密码（改密码会让应用专用密码全部作废）
 * - [ALERT] Application-specific password required：填的是账号的登录密码
 * - [ALERT] Please log in via your web browser / Web login required：Google 拦下了这次登录，要先在网页上登录确认
 * - Your account is not enabled for IMAP use：Workspace 的管理员关了 IMAP
 * - [ALERT] Too many simultaneous connections / [THROTTLED]：连接太多、被限速
 */
export function gmailFailure(error: unknown): GmailPickupError {
  if (error instanceof GmailPickupError) return error
  const err = (error ?? {}) as ImapErrorLike
  const raw = err.responseText || err.message || String(error)
  const detail = gmailDetail(raw)
  if (/application-specific password required/i.test(raw)) return new GmailPickupError('app_password_required', detail)
  if (/log ?in via your web browser|web ?login required|WEBALERT/i.test(raw)) return new GmailPickupError('web_login_required', detail)
  if (/not enabled for IMAP|IMAP access is disabled/i.test(raw)) return new GmailPickupError('imap_disabled', detail)
  if (/too many simultaneous connections|THROTTLED|exceeded (?:command or )?bandwidth/i.test(raw)) return new GmailPickupError('too_many_connections', detail)
  if (err.authenticationFailed || /AUTHENTICATIONFAILED|invalid credentials/i.test(raw)) return new GmailPickupError('auth_failed', detail)
  if (err.code && PROXY_CODES.has(err.code)) return new GmailPickupError('proxy', detail)
  if (err.code && TIMEOUT_CODES.has(err.code)) return new GmailPickupError('timeout', 'imap.gmail.com 没有响应')
  if (err.code && /^E[A-Z]+$/.test(err.code)) return new GmailPickupError('network', detail)
  if (err.code === 'NoConnection' || err.code === 'ClosedAfterConnectTLS' || err.code === 'ClosedAfterConnectText') return new GmailPickupError('network', detail)
  return new GmailPickupError('gmail', detail)
}

export interface GmailPickupInput {
  email: string
  appPassword: string
  boxes: MailBox[]
  top: number
}

/** 用应用专用密码经 IMAP 取一个 Gmail（含 Google Workspace 的邮箱）最近的邮件；连接放进连接池，自动刷新时复用 */
export async function pickupGmail(input: GmailPickupInput, proxy?: string) {
  try {
    return await withImap({ ...GMAIL_IMAP, user: input.email, pass: input.appPassword, proxy }, client => readGmail(client, input.boxes, input.top))
  } catch (error) {
    throw gmailFailure(error)
  }
}
