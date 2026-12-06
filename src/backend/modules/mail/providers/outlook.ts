import type { MailAccount } from '../mail-account.ts'
import { isHtml, parseAddress } from '../mail-content.ts'
import { MailFetchError, newestFirst, toMessage } from '../mail-message.ts'
import type { MailBox } from '../mail-message.ts'

interface RawMail {
  Date?: string
  From?: string
  To?: string
  Subject?: string
  Body?: string
}

interface RawResult {
  inbox?: RawMail[]
  junk?: RawMail[]
  code?: number
  message?: string
  msg?: string
  data?: RawResult | null
}

function normalize(box: MailBox, mail: RawMail) {
  const subject = (mail.Subject ?? '').trim()
  const body = mail.Body ?? ''
  const date = (mail.Date ?? '').trim()
  const from = parseAddress(mail.From ?? '')
  return toMessage({
    box,
    key: `${date}\n${from.address}\n${subject}`,
    date,
    from,
    to: parseAddress(mail.To ?? '').address,
    subject,
    html: isHtml(body),
    body,
  })
}

/**
 * 微软邮箱：调收信接口取最近的邮件（收件箱 + 垃圾箱，boxType=3）。接口出错时返回 { code, message }（HTTP 仍是 200），
 * 成功时直接是 { inbox, junk }（有的版本包在 data 里），两种都认
 */
export async function fetchOutlook(config: { apiUrl: string; num: number }, account: MailAccount) {
  const url = new URL(config.apiUrl)
  url.searchParams.set('email', `${account.email}----${account.password}`)
  url.searchParams.set('clientId', account.clientId)
  url.searchParams.set('refreshToken', account.refreshToken)
  url.searchParams.set('num', String(config.num))
  url.searchParams.set('boxType', '3')
  let response: Response
  try {
    response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30_000) })
  } catch (error) {
    const timeout = error instanceof Error && error.name === 'TimeoutError'
    throw new MailFetchError(timeout ? '收信接口 30 秒没有响应' : `连不上收信接口（${error instanceof Error ? error.message : String(error)}）`)
  }
  const raw = (await response.json().catch(() => null)) as RawResult | null
  const result = raw?.inbox || raw?.junk ? raw : raw?.data
  if (!result || (!Array.isArray(result.inbox) && !Array.isArray(result.junk))) {
    throw new MailFetchError(raw?.message || raw?.msg || `收信接口返回了无法识别的内容（HTTP ${response.status}）`)
  }
  return newestFirst([...(result.inbox ?? []).map(mail => normalize('inbox', mail)), ...(result.junk ?? []).map(mail => normalize('junk', mail))])
}
