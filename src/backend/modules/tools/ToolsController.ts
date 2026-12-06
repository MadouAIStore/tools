import { inject } from '@hazejs/core'
import type { HttpContext } from '@hazejs/core'
import { z } from 'zod'

import { input } from '~/app/support/http/request.ts'

import { GmailPickupService } from '../mail/GmailPickupService.ts'
import { GmailPickupVo, OutlookPickupVo } from '../mail/mail.vo.ts'
import { OutlookPickupService } from '../mail/OutlookPickupService.ts'
import { GmailPickupDto, OutlookPickupDto } from '../mail/pickup.dto.ts'
import { ResetSyncService } from './reset/ResetSyncService.ts'

/**
 * 工具里需要后端的部分：AI 额度重置同步与 Outlook / Gmail 取件。
 * 其余（2FA）都在浏览器里算，不经过服务器
 */
export class ToolsController {
  private readonly outlook = inject(OutlookPickupService)
  private readonly gmail = inject(GmailPickupService)
  private readonly resets = inject(ResetSyncService)

  resetFeed() {
    return this.resets.feed()
  }

  /** 返回里有邮件与新的授权码：不让浏览器与代理缓存 */
  async outlookPickup(ctx: HttpContext) {
    const data = await this.outlook.pickup(input(ctx, 'body', OutlookPickupDto))
    return Response.json(z.encode(OutlookPickupVo, data), { headers: { 'cache-control': 'no-store' } })
  }

  /** 返回里有邮件：不让浏览器与代理缓存 */
  async gmailPickup(ctx: HttpContext) {
    const data = await this.gmail.pickup(input(ctx, 'body', GmailPickupDto))
    return Response.json(z.encode(GmailPickupVo, data), { headers: { 'cache-control': 'no-store' } })
  }
}
