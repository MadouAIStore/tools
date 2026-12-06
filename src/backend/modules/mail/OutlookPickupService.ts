import { AppError } from '~/app/support/exceptions.ts'

import type { OutlookPickupInput } from './pickup.dto.ts'
import { pickupOutlook, PickupError } from './providers/microsoft.ts'
import { inlineRemoteImages } from './remote-images.ts'
import type { PickupFailure } from './providers/microsoft.ts'

/** 取件失败的说明（商城的前端按 code 另有中英文的说明与怎么办，这里是接口文档与没有对应文案时的兜底） */
const FAILURES: Record<PickupFailure, { status: number; message: string }> = {
  token_invalid: { status: 400, message: '授权码已失效：过期、被撤销，或账号改过密码，需要重新授权' },
  token_malformed: { status: 400, message: '授权码不完整或格式不对' },
  client_invalid: { status: 400, message: 'Client ID 不对：找不到这个应用，或与授权码不是同一个应用' },
  client_secret: { status: 400, message: '这个 Client ID 需要客户端密钥，只支持不带密钥的授权码' },
  interaction_required: { status: 400, message: '微软要求这个账号先在网页上完成验证' },
  account_blocked: { status: 400, message: '账号被锁定、停用或需要验证' },
  no_mail_scope: { status: 400, message: '这个授权码没有读邮件的权限' },
  imap_denied: { status: 400, message: '邮箱拒绝了 IMAP 登录：授权码与邮箱可能不是同一个账号' },
  timeout: { status: 504, message: '连接微软超时，请稍后再试' },
  network: { status: 502, message: '连不上微软的服务器，请稍后再试' },
  microsoft: { status: 502, message: '微软返回了错误' },
}

/**
 * Outlook 取件（工具页）：任何人粘贴自己的微软邮箱账号（Client ID + 授权码）取最近的邮件。
 * 本站只转一手：不保存账号，不记日志；直接连微软（与“收信接码”经第三方收信接口不同，也不核对是不是本站卖出的）
 */
export class OutlookPickupService {
  async pickup(input: OutlookPickupInput) {
    try {
      const result = await pickupOutlook(input)
      // 站外图片由本站取来内联：不少发件方（如 claude.ai）的图片不让别的网站显示
      await inlineRemoteImages(result.messages)
      return { email: input.email, ...result }
    } catch (error) {
      if (!(error instanceof PickupError)) throw error
      const { status, message } = FAILURES[error.failure]
      throw new AppError(status, message, { code: `outlook_${error.failure}`, details: { detail: error.detail } })
    }
  }
}
