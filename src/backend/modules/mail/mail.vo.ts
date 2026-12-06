import { z } from 'zod'

import { MAIL_PROVIDERS } from './mail-account.ts'
import { MAIL_SCOPES } from './mail.config.ts'

export const MailConfigVo = z.object({
  enabled: z.boolean(),
  outlook: z.boolean(),
  apiUrl: z.string(),
  gmail: z.boolean(),
  proxy: z.object({
    enabled: z.boolean(),
    host: z.string(),
    port: z.number().int(),
    username: z.string(),
    password: z.string().describe('不回显，始终为空'),
    hasPassword: z.boolean().describe('已经保存了代理密码'),
  }),
  num: z.number().int(),
  scope: z.enum(MAIL_SCOPES),
})

export const MailMessageVo = z.object({
  id: z.string().describe('按文件夹与邮件生成，刷新后同一封邮件不变'),
  box: z.enum(['inbox', 'junk']),
  date: z.string().describe('北京时间的 YYYY-MM-DD HH:mm:ss（微软邮箱为收信接口给的原样）'),
  from: z.object({ name: z.string(), address: z.string() }),
  to: z.string(),
  subject: z.string(),
  html: z.boolean().describe('正文是 HTML（否则是纯文本）'),
  body: z.string(),
  preview: z.string().describe('正文开头的纯文本'),
  codes: z.array(z.string()).describe('认出来的验证码'),
  links: z.array(z.object({ label: z.string(), url: z.string() })).describe('登录、验证、确认类的链接'),
})

export const MailboxVo = z.object({
  email: z.string(),
  provider: z.enum(MAIL_PROVIDERS),
  messages: z.array(MailMessageVo).describe('收件箱与垃圾箱合在一起，新的在前'),
})

export const ProxyTestVo = z.object({ ok: z.literal(true), message: z.string() })

export const OutlookPickupVo = z.object({
  email: z.string(),
  method: z.enum(['graph', 'imap']).describe('这次是经 Graph 还是 IMAP 读的'),
  refreshToken: z.string().describe('微软顺带换了新的授权码时为新的，否则为传来的那个；前端下次用它'),
  messages: z.array(MailMessageVo).describe('所取文件夹的邮件合在一起，新的在前'),
})

export const GmailPickupVo = z.object({
  email: z.string(),
  messages: z.array(MailMessageVo).describe('所取文件夹的邮件合在一起，新的在前'),
})
