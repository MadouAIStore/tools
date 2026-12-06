import { z } from 'zod'

/** Client ID：微软应用的 ID，8-4-4-4-12 的 UUID */
const CLIENT_ID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

/** Outlook 取件：账号由前端从“邮箱----密码----Client ID----授权码”里拆出来，密码不发过来 */
export const OutlookPickupDto = z.object({
  email: z.string().trim().toLowerCase().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, '邮箱地址不对'),
  clientId: z.string().trim().regex(CLIENT_ID, 'Client ID 应为 xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx 的样子'),
  refreshToken: z.string().trim().min(20, '授权码不完整').max(4000, '授权码太长'),
  boxes: z.array(z.enum(['inbox', 'junk'])).min(1).max(2).default(['inbox', 'junk']).describe('取哪几个文件夹'),
  top: z.number().int().min(1).max(20).default(10).describe('每个文件夹取最近几封'),
})
export type OutlookPickupInput = z.output<typeof OutlookPickupDto>

/**
 * Gmail 取件：邮箱 + 应用专用密码（Google 显示时每 4 个字母一组带空格，这里去掉空格）。
 * 只收应用专用密码的样子：账号的登录密码 Gmail 的 IMAP 本来就不认，也不该发到本站
 */
export const GmailPickupDto = z.object({
  email: z.string().trim().toLowerCase().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, '邮箱地址不对'),
  appPassword: z
    .string()
    .transform(value => value.replace(/\s+/g, '').toLowerCase())
    .pipe(z.string().regex(/^[a-z]{16}$/, '应用专用密码是 16 个字母（Google 显示时每 4 个一组）')),
  boxes: z.array(z.enum(['inbox', 'junk'])).min(1).max(2).default(['inbox', 'junk']).describe('取哪几个文件夹'),
  top: z.number().int().min(1).max(20).default(10).describe('每个文件夹取最近几封'),
})
export type GmailPickupInput = z.output<typeof GmailPickupDto>
