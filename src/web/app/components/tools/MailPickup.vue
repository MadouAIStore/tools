<script setup lang="ts" generic="A extends PickupAccountBase">
import type { MessageKey } from '~/i18n'
import { ApiError, errorMessage } from '~/composables/use-api'
import { copyText } from '~/utils/clipboard'
import type { ParsedPickup, PickupAccountBase, PickupProblem } from '~/utils/mail-pickup'
import { PICKUP_MAX_LINES, mailTime } from '~/utils/mail-pickup'
import type { MailMessage } from '~/utils/types'
import type { SelectOption } from '~/utils/ui'

// 取件工具的工作区（Outlook 取件、Gmail 取件共用）：粘贴账号，点一个邮箱取最近的邮件（收件箱 + 垃圾邮件，不限发件人）。
// 账号只在这个页面的内存里；怎么从一行里认出账号（parse）、怎么取（pickup）由页面给，这里只管界面。
// 宽屏是三栏（邮箱 | 邮件 | 正文），1024 宽时正文与邮件列表共用第二栏，手机上一次一栏、带返回。
// 文案：通用的在 tools.pickup，各工具自己的（格式、缺了什么、错误的说明、“正在连接…”）在 tools.<ns>
const props = defineProps<{
  /** i18n 的命名空间，也是接口错误码的前缀（outlook_ / gmail_） */
  ns: 'outlook' | 'gmail'
  parse: (text: string) => ParsedPickup<A>
  /** 取一个邮箱；via 是这次怎么取的（Outlook 的 Graph / IMAP），没有就不显示 */
  pickup: (account: A) => Promise<{ messages: MailMessage[]; via?: string }>
  /** 前端有说明的错误种类（错误码去掉前缀后的） */
  failures: readonly string[]
  /** 过一会儿可能自己好的失败：自动刷新遇到它们不停；其余（授权码失效、密码不对之类）再取也一样，自动刷新停下 */
  transient: readonly string[]
}>()
const emit = defineEmits<{ clear: [] }>()
const { t, locale } = useI18n()
const toast = useToast()

/** 各工具自己的文案（tools.<ns>.…）：键是拼出来的，种类由页面给（failures、解析出的 reason），i18n 的类型核对不到 */
function own(path: string, params?: Record<string, string | number>) {
  return t(`tools.${props.ns}.${path}` as MessageKey, params)
}

interface AccountState {
  status: 'idle' | 'loading' | 'ok' | 'error'
  messages: MailMessage[]
  via: string | null
  error: { failure: string | null; code: string; message: string; detail: string } | null
  fetchedAt: number | null
  /** 上一次刷新后新出现的邮件 */
  fresh: string[]
}

/** 每个文件夹取几封、自动刷新的间隔 */
const TOP = 10
const AUTO_SECONDS = 15

const text = ref('')
const parsed = computed(() => props.parse(text.value))
const accounts = computed(() => parsed.value.accounts)
const states = reactive<Record<string, AccountState>>({})

const selectedKey = ref<string | null>(null)
const selected = computed(() => accounts.value.find(item => item.key === selectedKey.value) ?? null)
const current = computed(() => (selectedKey.value ? (states[selectedKey.value] ?? null) : null))
const selectedMailId = ref<string | null>(null)
/** 窄屏上显示哪一栏 */
const pane = ref<'accounts' | 'list' | 'reader'>('accounts')
const workspace = ref<HTMLElement | null>(null)

// 输入框里去掉了正在看的邮箱：回到邮箱列表
watch(accounts, list => {
  if (selectedKey.value && !list.some(item => item.key === selectedKey.value)) {
    selectedKey.value = null
    selectedMailId.value = null
    pane.value = 'accounts'
  }
})

// ---- 输入 ----

const problemsShown = computed(() => parsed.value.problems.slice(0, 4))
function problemText(problem: PickupProblem) {
  const reason = own(`problem.${problem.reason}`, { first: problem.firstLine ?? 0 })
  return problem.email ? t('tools.pickup.problemWithEmail', { email: problem.email, reason }) : reason
}

async function paste() {
  try {
    const clip = (await navigator.clipboard.readText()).trim()
    if (!clip) return
    text.value = text.value.trim() ? `${text.value.trimEnd()}\n${clip}` : clip
    afterPaste()
  } catch {
    toast.error(t('tools.pickup.pasteFailed'))
  }
}

/** 粘贴后只认出一个邮箱、又没在看别的时，直接取件（多个邮箱时让人自己挑） */
function afterPaste() {
  nextTick(() => {
    if (!selectedKey.value && accounts.value.length === 1) select(accounts.value[0]!.key)
  })
}

function clearAll() {
  text.value = ''
  for (const key of Object.keys(states)) delete states[key]
  selectedKey.value = null
  selectedMailId.value = null
  pane.value = 'accounts'
  auto.value = false
  emit('clear')
}

// ---- 邮箱列表 ----

const accountQuery = ref('')
const visibleAccounts = computed(() => {
  const query = accountQuery.value.trim().toLowerCase()
  return query ? accounts.value.filter(item => item.key.includes(query)) : accounts.value
})

function accountStatus(key: string) {
  const state = states[key]
  if (!state || state.status === 'idle') return t('tools.pickup.status.idle')
  if (state.status === 'loading' && !state.messages.length) return t('tools.pickup.status.loading')
  if (state.status === 'error' && state.error) return errorTitle(state.error)
  if (!state.messages.length) return t('tools.pickup.status.empty')
  return t('tools.pickup.status.count', { count: state.messages.length, ago: ago(state.messages[0]!.date) })
}

/** 最新一封里的验证码：邮箱多时在列表上就能看到 */
function latestCode(key: string) {
  return states[key]?.messages[0]?.codes[0] ?? ''
}

function scrollToWorkspace() {
  // 只在一次一栏的窄屏上：换栏后回到这一栏的顶上
  if (window.innerWidth < 1024) workspace.value?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

function select(key: string) {
  if (selectedKey.value !== key) {
    selectedKey.value = key
    selectedMailId.value = states[key]?.messages[0]?.id ?? null
    box.value = 'all'
    mailQuery.value = ''
    countdown.value = AUTO_SECONDS
  }
  pane.value = 'list'
  if (!states[key] || states[key].status === 'idle') fetchAccount(key)
  nextTick(scrollToWorkspace)
}

// ---- 取件 ----

function stateOf(key: string) {
  states[key] ??= { status: 'idle', messages: [], via: null, error: null, fetchedAt: null, fresh: [] }
  return states[key]
}

async function fetchAccount(key: string) {
  const account = accounts.value.find(item => item.key === key)
  if (!account) return
  const state = stateOf(key)
  if (state.status === 'loading') return
  state.status = 'loading'
  if (key === selectedKey.value) countdown.value = AUTO_SECONDS
  try {
    const result = await props.pickup(account)
    const firstLoad = state.fetchedAt === null
    const before = new Set(state.messages.map(item => item.id))
    const wasNewest = selectedMailId.value !== null && selectedMailId.value === state.messages[0]?.id
    state.fresh = firstLoad ? [] : result.messages.filter(item => !before.has(item.id)).map(item => item.id)
    state.messages = result.messages
    state.via = result.via ?? null
    state.error = null
    state.status = 'ok'
    state.fetchedAt = Date.now()
    if (key === selectedKey.value) {
      // 正在看的是最新一封（或者还没选）时跟着换到新的最新一封；看着别的就不打扰
      const ids = new Set(result.messages.map(item => item.id))
      if (wasNewest || !selectedMailId.value || !ids.has(selectedMailId.value)) selectedMailId.value = result.messages[0]?.id ?? null
    }
    if (state.fresh.length) {
      const code = result.messages.find(item => state.fresh.includes(item.id) && item.codes.length)?.codes[0]
      toast.success(code ? t('tools.pickup.newCode', { code }) : t('tools.pickup.newMail', { count: state.fresh.length }))
    }
  } catch (error) {
    const code = error instanceof ApiError ? error.code.replace(new RegExp(`^${props.ns}_`), '') : ''
    const details = error instanceof ApiError ? (error.details as { detail?: string } | undefined) : undefined
    state.error = {
      failure: props.failures.includes(code) ? code : null,
      code,
      message: error instanceof ApiError && error.status === 429 && code === 'too_many_requests' ? t('tools.pickup.tooFast') : errorMessage(error),
      detail: details?.detail ?? '',
    }
    state.status = 'error'
    if (key === selectedKey.value && auto.value && !props.transient.includes(code) && code !== 'too_many_requests') auto.value = false
  }
}

function errorTitle(error: NonNullable<AccountState['error']>) {
  return error.failure ? own(`errors.${error.failure}.title`) : error.message
}

// ---- 邮件列表 ----

const box = ref<'all' | 'inbox' | 'junk'>('all')
const mailQuery = ref('')
const messages = computed(() => current.value?.messages ?? [])
const boxOptions = computed<SelectOption<'all' | 'inbox' | 'junk'>[]>(() => {
  const count = (which: 'inbox' | 'junk') => messages.value.filter(item => item.box === which).length
  const label = (name: string, n: number) => (n ? `${name} ${n}` : name)
  return [
    { value: 'all', label: label(t('tools.pickup.boxAll'), messages.value.length) },
    { value: 'inbox', label: label(t('tools.pickup.boxInbox'), count('inbox')) },
    { value: 'junk', label: label(t('tools.pickup.boxJunk'), count('junk')) },
  ]
})
const visibleMessages = computed(() => {
  const query = mailQuery.value.trim().toLowerCase()
  return messages.value
    .filter(item => box.value === 'all' || item.box === box.value)
    .filter(item => !query || `${item.subject} ${item.from.name} ${item.from.address} ${item.preview}`.toLowerCase().includes(query))
})
const selectedMessage = computed(() => messages.value.find(item => item.id === selectedMailId.value) ?? null)

function openMessage(id: string) {
  selectedMailId.value = id
  pane.value = 'reader'
  nextTick(scrollToWorkspace)
}

async function copy(value: string) {
  if (await copyText(value)) toast.success(t('common.copied'))
  else toast.error(t('common.copyFailed'))
}

// ---- 时间与自动刷新 ----

const now = ref(Date.now())
const auto = ref(false)
const countdown = ref(AUTO_SECONDS)
let timer: ReturnType<typeof setInterval> | undefined

function tick() {
  now.value = Date.now()
  const key = selectedKey.value
  // 页面在后台时不取：回到页面再接着数
  if (!auto.value || !key || document.hidden || current.value?.status === 'loading') return
  countdown.value -= 1
  if (countdown.value <= 0) fetchAccount(key)
}
watch(auto, on => {
  countdown.value = AUTO_SECONDS
  if (on && selectedKey.value && current.value?.status !== 'loading') fetchAccount(selectedKey.value)
})
onMounted(() => (timer = setInterval(tick, 1000)))
onBeforeUnmount(() => clearInterval(timer))

function ago(date: string) {
  const time = mailTime(date)
  if (time === null) return date
  const seconds = Math.max(0, (now.value - time) / 1000)
  if (seconds < 60) return t('tools.pickup.justNow')
  if (seconds < 3600) return t('tools.pickup.minutesAgo', { count: Math.floor(seconds / 60) })
  if (seconds < 86_400) return t('tools.pickup.hoursAgo', { count: Math.floor(seconds / 3600) })
  return t('tools.pickup.daysAgo', { count: Math.floor(seconds / 86_400) })
}

/** 完整的时间按读者本地的时区与语言 */
function fullTime(date: string) {
  const time = mailTime(date)
  if (time === null) return date
  return new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(time)
}

const updatedText = computed(() => {
  const state = current.value
  if (!state?.fetchedAt) return ''
  if (auto.value) return t('tools.pickup.autoIn', { count: Math.max(0, countdown.value) })
  const time = new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(state.fetchedAt)
  return t('tools.pickup.updatedAt', { time })
})

// ---- 窄屏的分栏 ----

const accountsClass = computed(() => (pane.value === 'accounts' ? 'flex' : 'hidden lg:flex'))
const listClass = computed(() => (pane.value === 'list' ? 'flex' : pane.value === 'accounts' ? 'hidden lg:flex' : 'hidden xl:flex'))
const readerClass = computed(() => (pane.value === 'reader' ? 'flex' : 'hidden xl:flex'))

</script>

<template>
  <div>
    <!-- 账号输入 -->
    <div class="space-y-3 p-5 sm:p-6">
      <div class="flex items-center justify-between gap-3">
        <label :for="`${ns}-accounts`" class="text-sm font-medium text-slate-800">{{ t('tools.pickup.inputLabel') }}</label>
        <div class="flex items-center gap-2">
          <button type="button" class="btn btn-default btn-sm" @click="paste"><Icon name="lucide:clipboard-paste" class="size-3.5" />{{ t('tools.pickup.paste') }}</button>
          <button v-if="text" type="button" class="btn btn-ghost btn-sm" @click="clearAll"><Icon name="lucide:eraser" class="size-3.5" />{{ t('tools.pickup.clear') }}</button>
        </div>
      </div>
      <UiTextarea :id="`${ns}-accounts`" v-model="text" mono :min-rows="3" :max-rows="7" :placeholder="t(`tools.${ns}.placeholder`)" spellcheck="false" autocomplete="off" @paste="afterPaste" />
      <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 text-xs">
        <p class="min-w-0 text-slate-500">
          <span class="text-slate-400">{{ t('tools.pickup.format') }}</span>
          <code class="mx-1 font-mono text-slate-700 [overflow-wrap:anywhere]">{{ t(`tools.${ns}.formatValue`) }}</code>
          <span class="block text-slate-400">{{ t(`tools.${ns}.formatNote`) }}</span>
        </p>
        <p v-if="text.trim()" class="flex shrink-0 items-center gap-1.5 font-medium" :class="accounts.length ? 'text-slate-700' : 'text-slate-500'">
          <Icon :name="accounts.length ? 'lucide:circle-check' : 'lucide:circle-dashed'" class="size-3.5" :class="accounts.length ? 'text-emerald-600' : 'text-slate-400'" />
          {{ accounts.length ? t('tools.pickup.recognized', { count: accounts.length }) : t('tools.pickup.recognizedNone') }}
        </p>
      </div>
      <!-- 没认出的行：指出第几行、缺了什么 -->
      <div v-if="parsed.problems.length || parsed.truncated" class="space-y-1 rounded-2xl bg-slate-900/[0.03] px-4 py-3 text-xs ring-1 ring-line">
        <p v-if="parsed.problems.length" class="flex items-center gap-1.5 font-medium text-slate-700">
          <Icon name="lucide:triangle-alert" class="size-3.5 text-amber-600" />{{ t('tools.pickup.problems', { count: parsed.problems.length }) }}
        </p>
        <ul class="space-y-0.5 pl-5 text-slate-500">
          <li v-for="problem in problemsShown" :key="problem.line" class="[overflow-wrap:anywhere]">
            <span class="text-slate-400 tabular-nums">{{ t('tools.pickup.problemLine', { line: problem.line }) }}</span> · {{ problemText(problem) }}
          </li>
          <li v-if="parsed.problems.length > problemsShown.length" class="text-slate-400">{{ t('tools.pickup.problemsMore', { count: parsed.problems.length - problemsShown.length }) }}</li>
          <li v-if="parsed.truncated" class="text-slate-400">{{ t('tools.pickup.truncated', { count: PICKUP_MAX_LINES }) }}</li>
        </ul>
      </div>
    </div>

    <!-- 工作区：邮箱 | 邮件 | 正文 -->
    <div
      v-if="accounts.length"
      ref="workspace"
      class="scroll-mt-20 border-t border-line lg:grid lg:h-[min(46rem,calc(100dvh-7rem))] lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_20rem_minmax(0,1fr)]"
    >
      <!-- 邮箱 -->
      <aside class="min-h-0 flex-col lg:border-r lg:border-line" :class="accountsClass">
        <div class="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
          <h2 class="text-xs font-medium text-slate-500">{{ t('tools.pickup.mailboxes') }}</h2>
          <span class="text-xs text-slate-400 tabular-nums">{{ accounts.length }}</span>
        </div>
        <div v-if="accounts.length > 6" class="px-3 pb-2">
          <UiInput v-model="accountQuery" size="sm" icon="lucide:search" clearable :placeholder="t('tools.pickup.search')" />
        </div>
        <ul class="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
          <li v-for="account in visibleAccounts" :key="account.key">
            <button
              type="button"
              class="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors"
              :class="account.key === selectedKey ? 'bg-slate-900/[0.06]' : 'hover:bg-slate-900/[0.03]'"
              :aria-current="account.key === selectedKey ? 'true' : undefined"
              @click="select(account.key)"
            >
              <span class="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-900/5 text-sm font-semibold text-slate-600 uppercase">
                {{ account.email[0] }}
                <span v-if="states[account.key]?.fresh.length" class="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-brand-500 ring-2 ring-panel" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium text-slate-800">{{ account.email }}</span>
                <span class="flex min-w-0 items-center gap-1 text-xs" :class="states[account.key]?.status === 'error' ? 'text-rose-600' : 'text-slate-400'">
                  <Icon v-if="states[account.key]?.status === 'loading'" name="lucide:loader-circle" class="size-3 shrink-0 animate-spin" />
                  <Icon v-else-if="states[account.key]?.status === 'error'" name="lucide:circle-alert" class="size-3 shrink-0" />
                  <span class="truncate">{{ accountStatus(account.key) }}</span>
                </span>
              </span>
              <span v-if="latestCode(account.key)" class="shrink-0 rounded-lg bg-slate-900/5 px-1.5 py-0.5 font-mono text-xs font-semibold tracking-wider text-slate-700">{{ latestCode(account.key) }}</span>
            </button>
          </li>
          <li v-if="!visibleAccounts.length" class="px-3 py-6 text-center text-xs text-slate-400">{{ t('tools.pickup.noMatch') }}</li>
        </ul>
      </aside>

      <!-- 邮件列表 -->
      <section class="min-h-0 flex-col xl:border-r xl:border-line" :class="listClass">
        <div v-if="!selected" class="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <span class="flex size-12 items-center justify-center rounded-2xl bg-slate-900/5 text-slate-500"><Icon name="lucide:mouse-pointer-click" class="size-5" /></span>
          <p class="text-sm text-slate-500">{{ t('tools.pickup.pickHint') }}</p>
        </div>
        <template v-else>
          <div class="space-y-3 border-b border-line p-4">
            <div class="flex items-center gap-2">
              <button type="button" class="btn btn-ghost btn-sm -ml-2 shrink-0 px-2 lg:hidden" :aria-label="t('tools.pickup.back')" @click="pane = 'accounts'">
                <Icon name="lucide:chevron-left" class="size-4" />
              </button>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold text-slate-900">{{ selected.email }}</p>
                <p class="truncate text-xs text-slate-400 tabular-nums">
                  {{ updatedText }}<template v-if="current?.via"> · {{ t('tools.pickup.via', { method: current.via }) }}</template>
                </p>
              </div>
              <button type="button" class="btn btn-ghost btn-sm shrink-0 px-2" :aria-label="t('tools.pickup.copyEmail')" :title="t('tools.pickup.copyEmail')" @click="copy(selected.email)">
                <Icon name="lucide:copy" class="size-4" />
              </button>
              <button type="button" class="btn btn-default btn-sm shrink-0" :disabled="current?.status === 'loading'" @click="fetchAccount(selected.key)">
                <Icon name="lucide:refresh-cw" class="size-3.5" :class="current?.status === 'loading' && 'animate-spin'" />{{ t('tools.pickup.refresh') }}
              </button>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <UiSegmented v-model="box" size="sm" :options="boxOptions" />
              <UiSwitch v-model="auto" size="sm">{{ t('tools.pickup.auto') }}</UiSwitch>
            </div>
            <UiInput v-if="messages.length > 4" v-model="mailQuery" size="sm" icon="lucide:search" clearable :placeholder="t('tools.pickup.mailSearch')" />
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto p-2">
            <!-- 出错：说清是什么问题、怎么办，附微软 / Gmail 的原话 -->
            <div v-if="current?.status === 'error' && current.error" class="m-2 space-y-2 rounded-2xl bg-slate-900/[0.03] p-4 ring-1 ring-line">
              <p class="flex items-center gap-2 text-sm font-medium text-slate-800">
                <Icon name="lucide:circle-alert" class="size-4 shrink-0 text-rose-600" />{{ errorTitle(current.error) }}
              </p>
              <p v-if="current.error.failure" class="text-xs leading-relaxed text-slate-500">{{ own(`errors.${current.error.failure}.hint`) }}</p>
              <p v-if="current.error.detail" class="rounded-lg bg-slate-900/[0.04] px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-slate-500 [overflow-wrap:anywhere]">
                <span class="font-sans text-slate-400">{{ t(`tools.${ns}.detail`) }}</span>{{ current.error.detail }}
              </p>
              <button type="button" class="btn btn-default btn-sm" @click="fetchAccount(selected.key)"><Icon name="lucide:rotate-cw" class="size-3.5" />{{ t('tools.pickup.retry') }}</button>
            </div>

            <div v-if="current?.status === 'loading' && !messages.length" class="space-y-2 p-2" aria-busy="true">
              <p class="flex items-center gap-2 px-1 pb-1 text-xs text-slate-400"><Icon name="lucide:loader-circle" class="size-3.5 animate-spin" />{{ t(`tools.${ns}.loading`) }}</p>
              <div v-for="i in 4" :key="i" class="skeleton h-[4.25rem] rounded-xl" />
            </div>

            <div v-else-if="current?.status === 'ok' && !messages.length" class="flex flex-col items-center gap-2 px-6 py-12 text-center">
              <span class="flex size-12 items-center justify-center rounded-2xl bg-slate-900/5 text-slate-500"><Icon name="lucide:inbox" class="size-5" /></span>
              <p class="text-sm font-medium text-slate-700">{{ t('tools.pickup.empty') }}</p>
              <p class="max-w-xs text-xs leading-relaxed text-slate-400">{{ t('tools.pickup.emptyHint') }}</p>
            </div>

            <p v-else-if="messages.length && !visibleMessages.length" class="px-4 py-10 text-center text-xs text-slate-400">{{ t('tools.pickup.noMailMatch') }}</p>

            <ul v-if="visibleMessages.length" class="space-y-0.5">
              <li v-for="message in visibleMessages" :key="message.id">
                <div
                  role="button"
                  tabindex="0"
                  class="cursor-pointer rounded-xl px-3 py-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-400"
                  :class="message.id === selectedMailId ? 'bg-slate-900/[0.06]' : 'hover:bg-slate-900/[0.03]'"
                  :aria-current="message.id === selectedMailId ? 'true' : undefined"
                  @click="openMessage(message.id)"
                  @keydown.enter.prevent="openMessage(message.id)"
                  @keydown.space.prevent="openMessage(message.id)"
                >
                  <div class="flex items-center gap-2">
                    <span v-if="current?.fresh.includes(message.id)" class="size-2 shrink-0 rounded-full bg-brand-500" :title="t('tools.pickup.fresh')" />
                    <span class="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{{ message.from.name || message.from.address || t('tools.pickup.unknownSender') }}</span>
                    <span class="shrink-0 text-xs text-slate-400 tabular-nums" :title="fullTime(message.date)">{{ ago(message.date) }}</span>
                  </div>
                  <p class="mt-0.5 truncate text-sm text-slate-700">{{ message.subject || t('tools.pickup.noSubject') }}</p>
                  <p v-if="message.preview" class="mt-0.5 line-clamp-1 text-xs text-slate-400">{{ message.preview }}</p>
                  <div v-if="message.codes.length || message.box === 'junk'" class="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <button
                      v-for="code in message.codes"
                      :key="code"
                      type="button"
                      class="inline-flex items-center gap-1 rounded-lg bg-panel px-2 py-0.5 font-mono text-sm font-semibold tracking-wider text-slate-900 ring-1 ring-slate-900/10 transition hover:ring-brand-400"
                      :aria-label="t('tools.pickup.copyCode', { code })"
                      @click.stop="copy(code)"
                      @keydown.stop
                    >
                      {{ code }}<Icon name="lucide:copy" class="size-3 text-slate-400" />
                    </button>
                    <span v-if="message.box === 'junk'" class="chip bg-slate-900/5 text-slate-500">{{ t('tools.pickup.junk') }}</span>
                  </div>
                </div>
              </li>
            </ul>
          </div>
        </template>
      </section>

      <!-- 正文 -->
      <section class="min-h-0 flex-col" :class="readerClass">
        <div class="flex items-center border-b border-line px-2 py-2 xl:hidden">
          <button type="button" class="btn btn-ghost btn-sm" @click="pane = 'list'"><Icon name="lucide:chevron-left" class="size-4" />{{ t('tools.pickup.backToList') }}</button>
        </div>
        <div v-if="selectedMessage && selected" class="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-5">
          <ToolsPickupReader :message="selectedMessage" :mailbox="selected.email" :ago="ago(selectedMessage.date)" :time="fullTime(selectedMessage.date)" />
        </div>
        <div v-else class="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <span class="flex size-12 items-center justify-center rounded-2xl bg-slate-900/5 text-slate-500"><Icon name="lucide:mail-open" class="size-5" /></span>
          <p class="text-sm text-slate-500">{{ t('tools.pickup.readHint') }}</p>
        </div>
      </section>
    </div>

  </div>
</template>
