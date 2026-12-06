import { z } from 'zod'

export const MAIL_SCOPES = ['sold', 'any'] as const

/** Gmail 的 IMAP 走的 SOCKS5 代理（服务器连不上 Google，或者想固定出口 IP 时） */
export const MailProxyDto = z.object({
  enabled: z.boolean().default(false),
  host: z.string().trim().max(200).default('').describe('代理服务器的域名或 IP（不带 socks5://）'),
  port: z.number().int().min(1).max(65535).default(1080),
  username: z.string().trim().max(200).default(''),
  password: z.string().max(200).default('').describe('留空表示不修改'),
})

/** 收信接码的配置：存在站点设置表的 mail 项，平台管理员在站点设置中修改 */
export const MailConfigDto = z.object({
  enabled: z.boolean().default(false).describe('开启后，买家可以在订单页与“收信”页查看购买的邮箱里的邮件'),
  outlook: z.boolean().default(true).describe('微软邮箱（Outlook / Hotmail）：经收信接口取信'),
  apiUrl: z
    .string()
    .trim()
    .max(300)
    .default('https://query.paopaodw.com/api/GetLastEmails')
    .refine(value => /^https?:\/\/[^\s/]+/i.test(value), '请填写收信接口的地址（http:// 或 https:// 开头）')
    .describe('收信接口：GET，参数 email（邮箱----密码）、clientId、refreshToken、num、boxType'),
  gmail: z.boolean().default(false).describe('Gmail：本站直接经 IMAP 取信（要用应用专用密码），可以走 SOCKS5 代理'),
  proxy: MailProxyDto.prefault({}),
  num: z.number().int().min(1).max(50).default(10).describe('每次取最近几封（收件箱与垃圾箱各取这么多）'),
  scope: z
    .enum(MAIL_SCOPES)
    .default('sold')
    .describe('sold 只能查看在本站购买的邮箱（要与已发货的卡密对得上）；any 任何账号都能查看'),
})
export type MailConfig = z.output<typeof MailConfigDto>

export const FetchMailDto = z.object({
  account: z
    .string()
    .trim()
    .min(1, '请粘贴邮箱账号')
    .max(4000)
    .describe('邮箱账号：订单中发货的那一行（邮箱----密码----clientId----refreshToken，或 Gmail 的 邮箱----应用专用密码）'),
})
export type FetchMailInput = z.output<typeof FetchMailDto>

/** 后台试一下：用还没保存的配置 */
export const TestMailDto = MailConfigDto.extend(FetchMailDto.shape)
export type TestMailInput = z.output<typeof TestMailDto>
