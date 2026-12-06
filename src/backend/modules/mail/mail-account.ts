/**
 * 卡密里的邮箱账号：一行“邮箱----密码”，后面还可以跟别的段（顺序不定，按样子认）。
 * - 微软邮箱（outlook）：clientId 是 UUID，refreshToken 是剩下最长的一段
 * - Gmail（gmail）：IMAP 要用应用专用密码（16 个小写字母，Google 显示时每 4 个一组带空格），哪一段像就用哪一段，
 *   都不像时用第二段
 * 商城前端也有一份同样的识别（utils/mail.ts），改的时候一起改
 */
export const MAIL_PROVIDERS = ['outlook', 'gmail'] as const
export type MailProvider = (typeof MAIL_PROVIDERS)[number]

export interface MailAccount {
  provider: MailProvider
  email: string
  password: string
  /** outlook */
  clientId: string
  refreshToken: string
  /** gmail：登录 IMAP 用的应用专用密码（去掉空格） */
  appPassword: string
}

const OUTLOOK = /^[^\s@]+@(outlook|hotmail|live|msn)\.[a-z.]{2,}$/i
const GMAIL = /^[^\s@]+@(gmail|googlemail)\.com$/i
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
const APP_PASSWORD = /^[a-z]{4} ?[a-z]{4} ?[a-z]{4} ?[a-z]{4}$/

function providerOf(email: string): MailProvider | null {
  if (OUTLOOK.test(email)) return 'outlook'
  if (GMAIL.test(email)) return 'gmail'
  return null
}

/** 一行中的账号；不是支持的邮箱时为 null */
function parseLine(line: string): MailAccount | null {
  const parts = line
    .trim()
    .split(/-{4,}|\t/)
    .map(part => part.trim())
  const email = parts[0] ?? ''
  const provider = providerOf(email)
  if (!provider || parts.length < 2 || !parts[1]) return null
  const rest = parts.slice(2).filter(Boolean)
  const account: MailAccount = { provider, email: email.toLowerCase(), password: parts[1], clientId: '', refreshToken: '', appPassword: '' }
  if (provider === 'outlook') {
    account.clientId = rest.find(part => UUID.test(part)) ?? ''
    account.refreshToken = rest.filter(part => part !== account.clientId && part.length >= 20).sort((a, b) => b.length - a.length)[0] ?? ''
  } else {
    account.appPassword = (parts.slice(1).find(part => APP_PASSWORD.test(part)) ?? parts[1]).replace(/\s+/g, '')
  }
  return account
}

/** 文字（卡密、发货内容）中的全部邮箱账号，同一个邮箱只取第一次出现的 */
export function findMailAccounts(text: string): MailAccount[] {
  const accounts = new Map<string, MailAccount>()
  for (const line of text.split(/\r?\n/)) {
    const account = parseLine(line)
    if (account && !accounts.has(account.email)) accounts.set(account.email, account)
  }
  return [...accounts.values()]
}

/**
 * 同一个账号：邮箱（不分大小写）与密码都对得上。
 * Gmail 的卡密可能是“邮箱----密码----应用专用密码”，买家只粘贴“邮箱----应用专用密码”时按应用专用密码对
 */
export function sameAccount(a: MailAccount, b: MailAccount) {
  if (a.email !== b.email) return false
  return a.password === b.password || (a.provider === 'gmail' && !!a.appPassword && a.appPassword === b.appPassword)
}
