import { inject } from '@hazejs/core'

import { AppError } from '~/app/support/exceptions.ts'

import { MailConfigDto } from './mail.config.ts'
import { proxyUrl } from './mail-proxy.ts'
import { MailConfigRepository } from './MailConfigRepository.ts'
import type { GmailPickupInput } from './pickup.dto.ts'
import { pickupGmail, GmailPickupError } from './providers/gmail.ts'
import type { GmailFailure } from './providers/gmail.ts'
import { inlineRemoteImages } from './remote-images.ts'

/** 取件失败的说明（商城的前端按 code 另有中英文的说明与怎么办，这里是接口文档与没有对应文案时的兜底） */
const FAILURES: Record<GmailFailure, { status: number; message: string }> = {
  auth_failed: { status: 400, message: 'Gmail 拒绝了登录：应用专用密码不对、已被撤销，或账号改过密码' },
  app_password_required: { status: 400, message: '这是账号的登录密码，Gmail 只认应用专用密码' },
  web_login_required: { status: 400, message: 'Google 拦下了这次登录，要先在网页上登录这个账号确认' },
  imap_disabled: { status: 400, message: '这个邮箱没有开放 IMAP' },
  too_many_connections: { status: 429, message: 'Gmail 说这个账号的连接太多，请稍后再试' },
  proxy: { status: 502, message: '本站连 Gmail 用的代理连不上，请稍后再试' },
  timeout: { status: 504, message: '连接 Gmail 超时，请稍后再试' },
  network: { status: 502, message: '连不上 Gmail 的服务器，请稍后再试' },
  gmail: { status: 502, message: 'Gmail 返回了错误' },
}

/**
 * Gmail 取件（工具页）：任何人粘贴自己的 Gmail 账号（邮箱 + 应用专用密码）取最近的邮件。
 * 本站只转一手：不保存账号，不记日志；直接经 IMAP 连 Google（与“收信接码”不同，不核对是不是本站卖出的）。
 * 服务器连不上 Google 时用“收信接码”里配置的 SOCKS5 代理（开启了才用）
 */
export class GmailPickupService {
  private readonly config = inject(MailConfigRepository)

  private async proxy() {
    const parsed = MailConfigDto.safeParse((await this.config.read()) ?? {})
    return parsed.success ? proxyUrl(parsed.data.proxy) : undefined
  }

  async pickup(input: GmailPickupInput) {
    try {
      const messages = await pickupGmail(input, await this.proxy())
      await inlineRemoteImages(messages)
      return { email: input.email, messages }
    } catch (error) {
      if (!(error instanceof GmailPickupError)) throw error
      const { status, message } = FAILURES[error.failure]
      throw new AppError(status, message, { code: `gmail_${error.failure}`, details: { detail: error.detail } })
    }
  }
}
