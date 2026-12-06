<script setup lang="ts">
import { copyText } from '~/utils/clipboard'
import type { MailMessage } from '~/utils/types'

// 取件工具（Outlook、Gmail）的阅读栏：标题、发件人、时间，验证码与链接放在正文前面，正文在沙箱 iframe 里（禁用脚本，与 MailViewer 一样不用 v-html）
const props = defineProps<{ message: MailMessage; mailbox: string; ago: string; time: string }>()
const { t } = useI18n()
const toast = useToast()

async function copy(text: string) {
  if (await copyText(text)) toast.success(t('common.copied'))
  else toast.error(t('common.copyFailed'))
}

function escapeHtml(text: string) {
  return text.replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]!)
}

/**
 * iframe 的内容：邮件只有浅色一套，套一层基础样式；链接在新窗口打开、不带来源；
 * CSP 只放行 https 与内联的图片、样式（正文里的脚本本来就被 sandbox 禁了）
 */
const srcdoc = computed(() => {
  const head =
    '<meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline' https:; font-src https: data:">` +
    '<base target="_blank"><style>html{color-scheme:light}body{margin:0;padding:16px;font:14px/1.6 system-ui,-apple-system,"PingFang SC",sans-serif;color:#1e293b;background:#fff;word-break:break-word;overflow-wrap:anywhere}img{max-width:100%;height:auto}a{color:#4f46e5}</style>'
  const { body, html } = props.message
  return html ? `<!doctype html>${head}${body}` : `<!doctype html>${head}<pre style="white-space:pre-wrap;font:inherit;margin:0">${escapeHtml(body)}</pre>`
})
</script>

<template>
  <article class="flex min-h-0 flex-1 flex-col gap-4">
    <header class="space-y-3">
      <h2 class="text-lg leading-snug font-semibold tracking-tight text-slate-900 [overflow-wrap:anywhere]">{{ message.subject || t('tools.pickup.noSubject') }}</h2>
      <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
        <dt class="text-slate-400">{{ t('tools.pickup.from') }}</dt>
        <dd class="min-w-0 text-slate-700 [overflow-wrap:anywhere]">
          <template v-if="message.from.name">
            <span class="font-medium">{{ message.from.name }}</span>{{ ' ' }}<span class="text-slate-500">&lt;{{ message.from.address }}&gt;</span>
          </template>
          <template v-else>{{ message.from.address || t('tools.pickup.unknownSender') }}</template>
        </dd>
        <dt class="text-slate-400">{{ t('tools.pickup.to') }}</dt>
        <dd class="min-w-0 truncate text-slate-700">{{ message.to || mailbox }}</dd>
        <dt class="text-slate-400">{{ t('tools.pickup.time') }}</dt>
        <dd class="text-slate-700 tabular-nums">{{ time }}<span class="text-slate-400"> · {{ ago }}</span></dd>
        <dt class="text-slate-400">{{ t('tools.pickup.folder') }}</dt>
        <dd class="text-slate-700">{{ message.box === 'junk' ? t('tools.pickup.boxJunk') : t('tools.pickup.boxInbox') }}</dd>
      </dl>
    </header>

    <!-- 验证码：最显眼，点一下复制 -->
    <div v-if="message.codes.length" class="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900/[0.03] p-3 ring-1 ring-line">
      <span class="mr-1 text-xs font-medium text-slate-500">{{ t('tools.pickup.code') }}</span>
      <button
        v-for="code in message.codes"
        :key="code"
        type="button"
        class="inline-flex items-center gap-2 rounded-xl bg-panel px-3 py-1.5 font-mono text-xl font-semibold tracking-[0.12em] text-slate-900 ring-1 ring-slate-900/10 transition hover:ring-brand-400 active:scale-[0.98]"
        :aria-label="t('tools.pickup.copyCode', { code })"
        @click="copy(code)"
      >
        {{ code }}<Icon name="lucide:copy" class="size-4 text-slate-400" />
      </button>
    </div>

    <div v-if="message.links.length" class="space-y-1.5">
      <p class="text-xs font-medium text-slate-500">{{ t('tools.pickup.links') }}</p>
      <div class="flex flex-wrap gap-2">
        <a v-for="link in message.links" :key="link.url" :href="link.url" target="_blank" rel="noopener noreferrer" class="btn btn-default btn-sm max-w-full">
          <Icon name="lucide:external-link" class="size-3.5 shrink-0" /><span class="truncate">{{ link.label || t('tools.pickup.openLink') }}</span>
        </a>
      </div>
    </div>

    <iframe
      :srcdoc="srcdoc"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerpolicy="no-referrer"
      class="h-[70vh] w-full shrink-0 rounded-2xl bg-white ring-1 ring-line lg:h-auto lg:min-h-[24rem] lg:flex-1"
      :title="message.subject || t('tools.pickup.noSubject')"
    />
  </article>
</template>
