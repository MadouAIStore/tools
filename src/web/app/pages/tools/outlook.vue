<script setup lang="ts">
import type { OutlookPickupAccount } from '~/utils/mail-pickup'
import { parseOutlookAccounts } from '~/utils/mail-pickup'
import type { OutlookPickup } from '~/utils/types'

// Outlook 取件：粘贴微软邮箱账号（邮箱----密码----Client ID----授权码），点一个邮箱取最近的邮件（收件箱 + 垃圾邮件，不限发件人）。
// 密码在浏览器里就丢掉，取件时只把邮箱、Client ID、授权码发给 /shop/tools/outlook，由后端直接连微软。工作区是 ToolsMailPickup
const { t } = useI18n()
useHead({ title: () => t('tools.outlook.title') })
useSeoMeta({ description: () => t('tools.outlook.description') })

const FAILURES = ['token_invalid', 'token_malformed', 'client_invalid', 'client_secret', 'interaction_required', 'account_blocked', 'no_mail_scope', 'imap_denied', 'timeout', 'network', 'microsoft'] as const
const TRANSIENT = ['timeout', 'network', 'microsoft'] as const

/** 微软换令牌时常顺带换一个新的授权码：记下来下次用；输入框里换了授权码时以新粘贴的为准 */
const rotated = new Map<string, { pasted: string; token: string }>()

async function pickup(account: OutlookPickupAccount) {
  const known = rotated.get(account.key)
  const refreshToken = known?.pasted === account.refreshToken ? known.token : account.refreshToken
  const result = await api<OutlookPickup>('/shop/tools/outlook', {
    method: 'POST',
    body: { email: account.email, clientId: account.clientId, refreshToken, boxes: ['inbox', 'junk'], top: 10 },
  })
  rotated.set(account.key, { pasted: account.refreshToken, token: result.refreshToken })
  return { messages: result.messages, via: result.method === 'graph' ? 'Graph' : 'IMAP' }
}

const STEPS = computed(() => [
  { title: t('tools.outlook.step1Title'), text: t('tools.outlook.step1Text') },
  { title: t('tools.outlook.step2Title'), text: t('tools.outlook.step2Text') },
  { title: t('tools.outlook.step3Title'), text: t('tools.outlook.step3Text') },
])
const FAQ = computed(() => [
  { q: t('tools.outlook.faq1Q'), a: t('tools.outlook.faq1A') },
  { q: t('tools.outlook.faq2Q'), a: t('tools.outlook.faq2A') },
  { q: t('tools.outlook.faq3Q'), a: t('tools.outlook.faq3A') },
])
</script>

<template>
  <ToolShell
    :title="t('tools.outlook.title')"
    :description="t('tools.outlook.description')"
    icon="lucide:mailbox"
    tool="outlook"
    :privacy="t('tools.outlook.privacy')"
    wide
  >
    <ToolsMailPickup ns="outlook" :parse="parseOutlookAccounts" :pickup="pickup" :failures="FAILURES" :transient="TRANSIENT" @clear="rotated.clear()" />

    <template #after>
      <ToolsSteps :title="t('tools.pickup.stepsTitle')" :steps="STEPS" />
      <ToolsFaq :title="t('tools.pickup.faqTitle')" :items="FAQ" />
    </template>
  </ToolShell>
</template>
