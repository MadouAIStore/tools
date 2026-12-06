import { defineRoutes } from '@hazejs/core'

import { endpoints } from '~/app/support/http/endpoint.ts'

import { GmailPickupVo, OutlookPickupVo } from '../../mail/mail.vo.ts'
import { GmailPickupDto, OutlookPickupDto } from '../../mail/pickup.dto.ts'
import { ToolsController } from '../ToolsController.ts'
import { ResetFeedVo } from '../reset/reset.vo.ts'

const api = endpoints('工具')

export default defineRoutes(r => {
  api(r.get('/shop/tools/ai-resets', [ToolsController, 'resetFeed']), {
    summary: 'AI 额度重置事件与各工具的最近同步时间',
    public: true,
    response: ResetFeedVo,
  })
  api(r.post('/shop/tools/outlook', [ToolsController, 'outlookPickup']), {
    summary: 'Outlook 取件：用 Client ID 与授权码（refresh token）直接向微软取最近的邮件（收件箱、垃圾邮件，不限发件人）',
    description: '密码不需要；本站不保存账号。微软换令牌时给了新的授权码就返回新的。失败时 code 为 outlook_<原因>，details.detail 是微软的原文',
    public: true,
    body: OutlookPickupDto,
    response: OutlookPickupVo,
    rateLimit: { max: 20, timeWindow: '1 minute' },
  })
  api(r.post('/shop/tools/gmail', [ToolsController, 'gmailPickup']), {
    summary: 'Gmail 取件：用应用专用密码经 IMAP 直接取最近的邮件（收件箱、垃圾邮件，不限发件人）',
    description: '账号的登录密码不需要，也不收；本站不保存账号。开启了“收信接码”的 SOCKS5 代理时经代理连。失败时 code 为 gmail_<原因>，details.detail 是 Gmail 的原话',
    public: true,
    body: GmailPickupDto,
    response: GmailPickupVo,
    rateLimit: { max: 20, timeWindow: '1 minute' },
  })
})
