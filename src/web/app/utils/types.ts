/** Data contracts used by the open-source tools. */
export interface MailMessage {
  id: string
  box: 'inbox' | 'junk'
  date: string
  from: { name: string; address: string }
  to: string
  subject: string
  html: boolean
  body: string
  preview: string
  codes: string[]
  links: { label: string; url: string }[]
}

export type MailProvider = 'outlook' | 'gmail'

export interface OutlookPickup {
  email: string
  method: 'graph' | 'imap'
  refreshToken: string
  messages: MailMessage[]
}

export interface GmailPickup {
  email: string
  messages: MailMessage[]
}
