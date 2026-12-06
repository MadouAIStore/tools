// 取件工具（Outlook 取件、Gmail 取件）：从粘贴的文字里认出账号，一行一个，---- 或 Tab 分隔，各段按样子认、不要求顺序。
// 只在浏览器里拆：用不上的段（Outlook 的密码、Gmail 的登录密码）认出来就丢掉，发到本站的只有取件要用的那几段

export interface PickupAccountBase {
  /** 小写的邮箱，同一个邮箱只认第一次 */
  key: string
  /** 第几行（从 1 数） */
  line: number
  email: string
}

export interface OutlookPickupAccount extends PickupAccountBase {
  clientId: string
  refreshToken: string
}

export interface GmailPickupAccount extends PickupAccountBase {
  /** 应用专用密码：16 个小写字母，去掉了空格 */
  appPassword: string
}

/** 缺了什么（i18n 的 tools.<工具>.problem.<reason>）；duplicate 是与前面某一行同一个邮箱 */
export type PickupProblemReason = 'noEmail' | 'noClientId' | 'noToken' | 'noAppPassword' | 'duplicate'

export interface PickupProblem {
  line: number
  reason: PickupProblemReason
  /** 认出来的邮箱（没有时为空），提示里用它指认是哪一行 */
  email: string
  /** duplicate：与第几行重复 */
  firstLine?: number
}

export interface ParsedPickup<A extends PickupAccountBase> {
  accounts: A[]
  problems: PickupProblem[]
  truncated: boolean
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
/** Google 的应用专用密码：16 个小写字母，显示时每 4 个一组带空格（后端 mail-account.ts 同一个样子） */
const APP_PASSWORD = /^[a-z]{4} ?[a-z]{4} ?[a-z]{4} ?[a-z]{4}$/
/** 授权码（refresh token）很长：微软个人账号的以 M. 开头、几百个字符；短于这个的不当授权码 */
const TOKEN_MIN = 20
/** 一次最多认这么多行（几千行的粘贴不卡页面） */
export const PICKUP_MAX_LINES = 1000

/** 一行拆成几段：---- 或 Tab 分隔，去掉两头的引号 */
function partsOf(raw: string) {
  return raw
    .split(/-{4,}|\t/)
    .map(part => part.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
}

/** 逐行认：line 返回这一行的账号（不含 key、line），或缺了什么 */
function parseLines<A extends PickupAccountBase>(text: string, line: (parts: string[], email: string) => Omit<A, 'key' | 'line' | 'email'> | Exclude<PickupProblemReason, 'noEmail' | 'duplicate'>): ParsedPickup<A> {
  const accounts: A[] = []
  const problems: PickupProblem[] = []
  const seen = new Map<string, number>()
  const lines = text.split(/\r?\n/)
  lines.slice(0, PICKUP_MAX_LINES).forEach((raw, index) => {
    const number = index + 1
    if (!raw.trim()) return
    const parts = partsOf(raw)
    const email = parts.find(part => EMAIL.test(part)) ?? ''
    if (!email) return problems.push({ line: number, reason: 'noEmail', email: '' })
    const result = line(parts, email)
    if (typeof result === 'string') return problems.push({ line: number, reason: result, email })
    const key = email.toLowerCase()
    const first = seen.get(key)
    if (first) return problems.push({ line: number, reason: 'duplicate', email, firstLine: first })
    seen.set(key, number)
    accounts.push({ ...result, key, line: number, email } as A)
  })
  return { accounts, problems, truncated: lines.length > PICKUP_MAX_LINES }
}

/** Outlook：邮箱----密码----Client ID----授权码。Client ID 是 UUID，授权码是剩下最长的一段（够长才算），其余的（密码）丢掉 */
export function parseOutlookAccounts(text: string) {
  return parseLines<OutlookPickupAccount>(text, (parts, email) => {
    const clientId = parts.find(part => UUID.test(part)) ?? ''
    if (!clientId) return 'noClientId'
    const refreshToken = parts.filter(part => part !== email && part !== clientId && part.length >= TOKEN_MIN && !/\s/.test(part)).sort((a, b) => b.length - a.length)[0]
    if (!refreshToken) return 'noToken'
    return { clientId, refreshToken }
  })
}

/**
 * Gmail：邮箱----密码----应用专用密码（还可以跟辅助邮箱、2FA 密钥，顺序不定）。只认应用专用密码的样子：
 * 登录密码 Gmail 的 IMAP 不认，也不该发出去；2FA 密钥是 32 位，不会被当成它。
 * 登录密码碰巧也是 16 个小写字母时：带空格的那段才是 Google 显示的样子，都不带空格时取靠后的（应用专用密码一般写在密码后面）
 */
export function parseGmailAccounts(text: string) {
  return parseLines<GmailPickupAccount>(text, parts => {
    const candidates = parts.filter(part => APP_PASSWORD.test(part))
    const appPassword = candidates.find(part => part.includes(' ')) ?? candidates.at(-1)
    if (!appPassword) return 'noAppPassword'
    return { appPassword: appPassword.replace(/\s+/g, '').toLowerCase() }
  })
}

/** 后端给的时间是北京时间的“YYYY-MM-DD HH:mm:ss”（modules/mail/imap-read.ts 的 formatDate），换成时间戳 */
export function mailTime(date: string) {
  const time = Date.parse(`${date.replace(' ', 'T')}+08:00`)
  return Number.isNaN(time) ? null : time
}
