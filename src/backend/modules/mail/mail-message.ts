import { sha256 } from '~/app/shared/random.ts'

import { findCodes, findLinks, mailText } from './mail-content.ts'

/** 取信失败：说明直接给买家看（经 MailService 转成 502） */
export class MailFetchError extends Error {
  override name = 'MailFetchError'
}

export type MailBox = 'inbox' | 'junk'

export interface MailInput {
  box: MailBox
  /** 生成 id 用：同一封邮件刷新后不变 */
  key: string
  date: string
  from: { name: string; address: string }
  to: string
  subject: string
  html: boolean
  body: string
}

/** 各取信方式取到的邮件整理成同一个样子（MailMessageVo） */
export function toMessage(mail: MailInput) {
  const subject = mail.subject.trim()
  const text = mailText(mail.body)
  return {
    id: sha256(`${mail.box}\n${mail.key}`).slice(0, 16),
    box: mail.box,
    date: mail.date,
    from: mail.from,
    to: mail.to,
    subject,
    html: mail.html,
    body: mail.body,
    preview: text.replace(/\s+/g, ' ').slice(0, 160),
    codes: findCodes(subject, text),
    links: findLinks(mail.body),
  }
}

export type MailMessage = ReturnType<typeof toMessage>

/** 时间是“YYYY-MM-DD HH:mm:ss”，按字符串比较即可，新的在前 */
export function newestFirst(messages: MailMessage[]) {
  return messages.sort((a, b) => b.date.localeCompare(a.date))
}
