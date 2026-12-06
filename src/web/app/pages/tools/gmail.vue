<script setup lang="ts">
import type { GmailPickupAccount } from '~/utils/mail-pickup'
import { parseGmailAccounts } from '~/utils/mail-pickup'
import type { GmailPickup } from '~/utils/types'

// Gmail 取件：粘贴 Gmail 账号（邮箱----密码----应用专用密码），点一个邮箱经 IMAP 取最近的邮件（收件箱 + 垃圾邮件，不限发件人）。
// 登录密码在浏览器里就丢掉（Gmail 的 IMAP 只认应用专用密码），取件时只把邮箱与应用专用密码发给 /shop/tools/gmail，
// 由后端经 IMAP 连 imap.gmail.com（连接留 60 秒，自动刷新时复用）。工作区是 ToolsMailPickup
const { t } = useI18n()
useHead({ title: () => t('tools.gmail.title') })
useSeoMeta({ description: () => t('tools.gmail.description') })

const FAILURES = ['auth_failed', 'app_password_required', 'web_login_required', 'imap_disabled', 'too_many_connections', 'proxy', 'timeout', 'network', 'gmail'] as const
const TRANSIENT = ['too_many_connections', 'proxy', 'timeout', 'network', 'gmail'] as const

async function pickup(account: GmailPickupAccount) {
  const result = await api<GmailPickup>('/shop/tools/gmail', {
    method: 'POST',
    body: { email: account.email, appPassword: account.appPassword, boxes: ['inbox', 'junk'], top: 10 },
  })
  return { messages: result.messages }
}

const STEPS = computed(() => [
  { title: t('tools.gmail.step1Title'), text: t('tools.gmail.step1Text') },
  { title: t('tools.gmail.step2Title'), text: t('tools.gmail.step2Text') },
  { title: t('tools.gmail.step3Title'), text: t('tools.gmail.step3Text') },
])
const FAQ = computed(() => [
  { q: t('tools.gmail.faq1Q'), a: t('tools.gmail.faq1A') },
  { q: t('tools.gmail.faq2Q'), a: t('tools.gmail.faq2A') },
  { q: t('tools.gmail.faq3Q'), a: t('tools.gmail.faq3A') },
])
</script>

<template>
  <ToolShell :title="t('tools.gmail.title')" :description="t('tools.gmail.description')" icon="lucide:mail" tool="gmail" :privacy="t('tools.gmail.privacy')" wide>
    <ToolsMailPickup ns="gmail" :parse="parseGmailAccounts" :pickup="pickup" :failures="FAILURES" :transient="TRANSIENT" />

    <template #after>
      <ToolsSteps :title="t('tools.pickup.stepsTitle')" :steps="STEPS" />
      <ToolsFaq :title="t('tools.pickup.faqTitle')" :items="FAQ" />
    </template>
  </ToolShell>
</template>
