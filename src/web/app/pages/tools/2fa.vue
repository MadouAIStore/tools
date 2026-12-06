<script setup lang="ts">
import type { MessageKey } from '~/i18n'
import { copyText } from '~/utils/clipboard'
import type { OtpParse, OtpProblem } from '~/utils/totp'
import { hotp, parseOtpInput } from '~/utils/totp'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
useHead({ title: () => t('tools.totp.title') })
useSeoMeta({ description: () => t('tools.totp.description') })

/** RFC 文档里的公开示例密钥，只用来演示 */
const EXAMPLE = 'JBSWY3DPEHPK3PXP'
/** 手打时停这么久才判断：密钥的前半截本身也是合法的 Base32，边打边算会出一串不停变的错码 */
const TYPING_IDLE = 450

const PROBLEM_KEY: Record<OtpProblem, MessageKey> = {
  tooLong: 'tools.totp.errors.tooLong',
  linkBad: 'tools.totp.errors.linkBad',
  hotp: 'tools.totp.errors.hotp',
  linkUnsupported: 'tools.totp.errors.linkUnsupported',
  linkNoSecret: 'tools.totp.errors.linkNoSecret',
  digits: 'tools.totp.errors.digits',
  period: 'tools.totp.errors.period',
  algorithm: 'tools.totp.errors.algorithm',
  looksLink: 'tools.totp.errors.looksLink',
  badChar: 'tools.totp.errors.badChar',
  incomplete: 'tools.totp.errors.incomplete',
}

// ── 输入：密钥只在这个页面的内存里，不保存、不发到服务器 ──────────
const field = ref<{ focus: (options?: FocusOptions) => void } | null>(null)
const input = ref('')
/** 已经生效的解析结果（粘贴立即生效，手打等停顿） */
const parsed = shallowRef<OtpParse | null>(null)
const typing = ref(false)
let typeTimer: ReturnType<typeof setTimeout> | undefined
/** 下一次输入变化立即生效（粘贴、示例、别的页面带来的密钥） */
let instant = false

function apply() {
  clearTimeout(typeTimer)
  typing.value = false
  parsed.value = input.value.trim() ? parseOtpInput(input.value) : null
}

function fill(value: string) {
  if (value === input.value) return apply()
  instant = true
  input.value = value
}

watch(input, (value) => {
  clearTimeout(typeTimer)
  if (instant || !value.trim()) {
    instant = false
    return apply()
  }
  // 打字的过程中不报错，停下来再说
  typing.value = true
  typeTimer = setTimeout(apply, TYPING_IDLE)
})

const config = computed(() => (parsed.value?.ok ? parsed.value : null))
const problem = computed(() => {
  const result = parsed.value
  return result && !result.ok && !typing.value ? t(PROBLEM_KEY[result.problem], result.params) : ''
})
const shortWarn = computed(() => !!config.value?.short && !typing.value)
const source = computed(() => [config.value?.issuer, config.value?.account].filter(Boolean).join(' · '))

function clear() {
  if (!input.value) return
  input.value = ''
  field.value?.focus()
}

const canPaste = ref(false)
async function paste() {
  try {
    const text = (await navigator.clipboard.readText()).trim()
    if (text) fill(text)
  } catch {
    toast.error(t('tools.totp.pasteFailed'))
    field.value?.focus()
  }
}

// ── 时间：对齐到整秒，验证码与秒数在整点上换 ──────────────────────
const now = ref(0)
let clock: ReturnType<typeof setTimeout> | undefined
function tick() {
  clearTimeout(clock)
  now.value = Date.now()
  clock = setTimeout(tick, 1000 - (now.value % 1000) + 8)
}

const counter = computed(() => (config.value && now.value ? Math.floor(now.value / 1000 / config.value.period) : -1))
const code = computed(() => (config.value && counter.value >= 0 ? hotp(config.value.key, counter.value, config.value.digits, config.value.algorithm) : ''))
const nextCode = computed(() => (config.value && counter.value >= 0 ? hotp(config.value.key, counter.value + 1, config.value.digits, config.value.algorithm) : ''))
const left = computed(() => (config.value ? config.value.period - (Math.floor(now.value / 1000) % config.value.period) : 0))
/** 快到期的提示按周期的比例算：30 秒的周期是最后 10 秒变黄、最后 5 秒变红 */
const tone = computed(() => {
  const period = config.value?.period ?? 30
  return left.value <= Math.max(1, Math.round(period / 6)) ? 'urgent' : left.value <= Math.round(period / 3) ? 'warn' : 'calm'
})
/** 从第几位起是后半段（6 位分成 3 + 3，8 位 4 + 4）：只是显示上的间距，复制的没有空格 */
const split = computed(() => Math.ceil((config.value?.digits ?? 6) / 2))
const grouped = (value: string) => `${value.slice(0, split.value)} ${value.slice(split.value)}`

// 圆环是一段与周期等长的 CSS 动画，用负的延迟对到当前时刻；每换一个验证码、回到这个标签页时重新对一次
const reducedMotion = ref(false)
const ringSync = ref(0)
const ringKey = computed(() => `${counter.value}:${ringSync.value}`)
const ringStyle = computed(() => {
  if (!config.value) return {}
  const { period } = config.value
  if (reducedMotion.value) return { strokeDashoffset: 100 * (1 - left.value / period) }
  void ringKey.value
  return { animationDuration: `${period}s`, animationDelay: `${-(Date.now() % (period * 1000))}ms` }
})

function onVisible() {
  if (document.hidden) return
  tick()
  ringSync.value++
}

// ── 复制 ──────────────────────────────────────────────────────────
const copied = ref<'' | 'current' | 'next'>('')
let copiedTimer: ReturnType<typeof setTimeout> | undefined
async function copy(which: 'current' | 'next') {
  const text = which === 'current' ? code.value : nextCode.value
  if (!text) return
  const focused = document.activeElement as HTMLElement | null
  const ok = await copyText(text)
  // http 部署下的复制要临时选中一个文本框，焦点会被带走
  if (focused && document.activeElement !== focused) focused.focus({ preventScroll: true })
  if (!ok) return toast.error(t('common.copyFailed'))
  copied.value = which
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = ''), 1600)
}

/** 回车：不等停顿，立即生成并复制 */
function submit() {
  apply()
  if (code.value) void copy('current')
}

onMounted(() => {
  tick()
  document.addEventListener('visibilitychange', onVisible)
  reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  canPaste.value = window.isSecureContext && typeof navigator.clipboard?.readText === 'function'

  // 账号整理页把密钥放在 # 后面带过来（不进服务器日志）；读到后从地址里去掉。以前的 ?secret= 也认
  const carried = new URLSearchParams(route.hash.slice(1)).get('secret') || (typeof route.query.secret === 'string' ? route.query.secret : '')
  if (carried) {
    fill(carried)
    const query = { ...route.query }
    delete query.secret
    void router.replace({ path: route.path, query, hash: '' })
  } else if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    // 有键盘的设备上直接可以粘贴；手机上不抢焦点，免得键盘弹出来
    field.value?.focus({ preventScroll: true })
  }
})
onBeforeUnmount(() => {
  clearTimeout(clock)
  clearTimeout(typeTimer)
  clearTimeout(copiedTimer)
  document.removeEventListener('visibilitychange', onVisible)
})

// ── 说明 ──────────────────────────────────────────────────────────
const STEPS = computed(() => [
  { title: t('tools.totp.step1Title'), text: t('tools.totp.step1Text') },
  { title: t('tools.totp.step2Title'), text: t('tools.totp.step2Text') },
  { title: t('tools.totp.step3Title'), text: t('tools.totp.step3Text') },
])
const FEATURES = computed(() => [
  { icon: 'lucide:lock-keyhole', title: t('tools.totp.feature1Title'), text: t('tools.totp.feature1Text') },
  { icon: 'lucide:zap', title: t('tools.totp.feature2Title'), text: t('tools.totp.feature2Text') },
  { icon: 'lucide:shield-check', title: t('tools.totp.feature3Title'), text: t('tools.totp.feature3Text') },
])
const CHECKS = computed(() => [
  { icon: 'lucide:wifi-off', title: t('tools.totp.verify1Title'), text: t('tools.totp.verify1Text') },
  { icon: 'lucide:eraser', title: t('tools.totp.verify2Title'), text: t('tools.totp.verify2Text') },
  { icon: 'lucide:plane', title: t('tools.totp.verify3Title'), text: t('tools.totp.verify3Text') },
  { icon: 'lucide:book-open-check', title: t('tools.totp.verify4Title'), text: t('tools.totp.verify4Text') },
])
const FAQ = computed(() => [
  { q: t('tools.totp.faq1Q'), a: t('tools.totp.faq1A') },
  { q: t('tools.totp.faq2Q'), a: t('tools.totp.faq2A') },
  { q: t('tools.totp.faq3Q'), a: t('tools.totp.faq3A') },
  { q: t('tools.totp.faq4Q'), a: t('tools.totp.faq4A') },
  { q: t('tools.totp.faq5Q'), a: t('tools.totp.faq5A') },
  { q: t('tools.totp.faq6Q'), a: t('tools.totp.faq6A') },
])

// 常见问题的结构化数据（搜索结果里能直接展开）
useHead(() => ({
  script: [
    {
      key: 'totp-faq',
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        'mainEntity': FAQ.value.map(item => ({ '@type': 'Question', 'name': item.q, 'acceptedAnswer': { '@type': 'Answer', 'text': item.a } })),
      }).replace(/</g, '\\u003c'),
    },
  ],
}))
</script>

<template>
  <ToolShell :title="t('tools.totp.title')" :description="t('tools.totp.description')" icon="lucide:shield-ellipsis" tool="totp">
    <UiField :label="t('tools.totp.secret')" :error="problem" :hint="shortWarn ? '' : t('tools.totp.secretHint')">
      <template #extra>
        <span class="hidden items-center gap-1.5 text-xs text-slate-400 sm:flex" aria-hidden="true">
          <kbd class="otp-kbd">Enter</kbd>{{ t('tools.totp.keyCopy') }}
          <kbd class="otp-kbd ml-2">Esc</kbd>{{ t('tools.totp.keyClear') }}
        </span>
      </template>
      <div class="relative">
        <UiTextarea
          ref="field"
          v-model="input"
          mono
          :min-rows="1"
          :max-rows="5"
          :maxlength="600"
          :invalid="!!problem"
          :placeholder="t('tools.totp.placeholder')"
          :aria-label="t('tools.totp.secret')"
          class="otp-input"
          :class="input && 'has-value'"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="done"
          @paste="instant = true"
          @keydown.enter.prevent="submit"
          @keydown.esc="clear"
        />
        <div class="absolute top-1.5 right-1.5 flex h-10 items-center">
          <Transition name="otp-swap" mode="out-in">
            <button v-if="input" key="clear" type="button" class="btn btn-ghost btn-sm btn-icon" :aria-label="t('common.clear')" @click="clear">
              <Icon name="lucide:x" class="size-4" />
            </button>
            <button v-else-if="canPaste" key="paste" type="button" class="btn btn-default btn-sm" @click="paste">
              <Icon name="lucide:clipboard-paste" class="size-3.5" />{{ t('tools.totp.paste') }}
            </button>
          </Transition>
        </div>
      </div>
      <Transition name="ui-msg">
        <p v-if="shortWarn" class="mt-1.5 flex items-start gap-1 text-xs text-amber-600">
          <Icon name="lucide:triangle-alert" class="mt-0.5 size-3.5 shrink-0" />{{ t('tools.totp.shortWarn') }}
        </p>
      </Transition>
    </UiField>

    <div class="otp-panel relative overflow-hidden rounded-2xl bg-panel ring-1 ring-line ring-inset" :class="copied && code && 'is-copied'">
      <Transition name="otp-swap" mode="out-in">
        <div v-if="config && code" key="code" class="transition-opacity duration-200" :class="typing && 'opacity-50'">
          <div class="flex min-h-[132px] items-center gap-3 p-4 sm:min-h-[156px] sm:gap-5 sm:p-6">
            <button
              type="button"
              class="group min-w-0 flex-1 rounded-xl text-left"
              :aria-label="t('tools.totp.copyAria', { code })"
              @click="copy('current')"
            >
              <span class="flex min-w-0 items-center gap-1.5 text-xs text-slate-400">
                <span class="shrink-0">{{ t('tools.totp.current') }}</span>
                <span v-if="source" class="min-w-0 truncate text-slate-500">· {{ source }}</span>
              </span>
              <span
                class="otp-code mt-1.5 flex font-mono leading-none font-semibold text-slate-900 tabular-nums"
                :class="[config.digits > 6 ? 'text-[32px] sm:text-5xl' : 'text-[40px] sm:text-[56px]', copied === 'current' && 'is-copied']"
              >
                <span v-for="(char, index) in code" :key="index" class="otp-digit" :class="index === split && 'ml-[0.3em]'" :style="{ '--i': index }">
                  <Transition name="otp-roll">
                    <span :key="char">{{ char }}</span>
                  </Transition>
                </span>
              </span>
              <span class="mt-2.5 flex h-4 items-center text-xs">
                <Transition name="otp-swap" mode="out-in">
                  <span v-if="copied === 'current'" key="copied" class="flex items-center gap-1 text-emerald-600">
                    <Icon name="lucide:check" class="size-3.5" />{{ t('common.copied') }}
                  </span>
                  <span v-else-if="tone === 'urgent'" key="urgent" class="flex items-center gap-1 text-rose-600">
                    <Icon name="lucide:timer" class="size-3.5" />{{ t('tools.totp.expiring') }}
                  </span>
                  <span v-else key="idle" class="flex items-center gap-1 text-slate-400 transition-colors group-hover:text-slate-700">
                    <Icon name="lucide:copy" class="size-3.5" />{{ t('tools.totp.copyHint') }}
                  </span>
                </Transition>
              </span>
            </button>

            <div
              class="relative size-14 shrink-0 transition-colors duration-500 sm:size-16"
              :class="tone === 'urgent' ? 'text-rose-500' : tone === 'warn' ? 'text-amber-500' : 'text-brand-500'"
              role="timer"
              :aria-label="t('tools.totp.secondsLeft', { n: left })"
            >
              <svg viewBox="0 0 64 64" class="size-full -rotate-90" aria-hidden="true">
                <circle cx="32" cy="32" r="27" fill="none" stroke-width="4" class="stroke-slate-900/8" />
                <circle
                  :key="ringKey"
                  cx="32"
                  cy="32"
                  r="27"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="4"
                  stroke-linecap="round"
                  pathLength="100"
                  class="otp-ring"
                  :class="!reducedMotion && 'is-live'"
                  :style="ringStyle"
                />
              </svg>
              <span class="absolute inset-0 flex items-center justify-center font-mono text-sm font-medium tabular-nums sm:text-base" aria-hidden="true">
                <span :key="left" :class="tone === 'urgent' && 'otp-beat'">{{ left }}</span>
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5 border-t border-line px-4 py-2.5 sm:px-6">
            <span class="chip bg-slate-900/5 font-mono text-slate-500 ring-1 ring-slate-900/8 ring-inset">{{ config.algorithm }}</span>
            <span class="chip bg-slate-900/5 text-slate-500 ring-1 ring-slate-900/8 ring-inset">{{ t('tools.totp.digits', { n: config.digits }) }}</span>
            <span class="chip bg-slate-900/5 text-slate-500 ring-1 ring-slate-900/8 ring-inset">{{ t('tools.totp.period', { n: config.period }) }}</span>
            <button
              type="button"
              class="btn btn-ghost btn-sm -mr-2 ml-auto gap-1.5"
              :class="tone === 'urgent' && 'text-slate-800'"
              :aria-label="t('tools.totp.nextAria', { code: nextCode })"
              @click="copy('next')"
            >
              <span class="text-slate-400">{{ t('tools.totp.next') }}</span>
              <span class="font-mono tabular-nums">{{ grouped(nextCode) }}</span>
              <Transition name="otp-swap" mode="out-in">
                <Icon v-if="copied === 'next'" key="copied" name="lucide:check" class="size-3.5 text-emerald-600" />
                <Icon v-else key="idle" name="lucide:copy" class="size-3.5 text-slate-400" />
              </Transition>
            </button>
          </div>
        </div>

        <div v-else key="empty" class="flex min-h-[178px] flex-col items-center justify-center p-5 text-center sm:min-h-[202px]">
          <span class="flex size-10 items-center justify-center rounded-xl text-brand-600 ring-1 ring-slate-900/10"><Icon name="lucide:lock-keyhole" class="size-5" /></span>
          <p class="mt-3 text-sm font-medium text-slate-800">{{ t('tools.totp.emptyTitle') }}</p>
          <p class="mt-1 text-xs text-slate-400">{{ t('tools.totp.emptyHint') }}</p>
          <button type="button" class="btn btn-default btn-sm mt-3.5" @click="fill(EXAMPLE)">
            <Icon name="lucide:sparkles" class="size-3.5" />{{ t('tools.totp.example') }}
          </button>
        </div>
      </Transition>
      <p class="sr-only" aria-live="polite">{{ copied ? t('common.copied') : '' }}</p>
    </div>

    <template #after>
      <ToolsSteps :title="t('tools.totp.stepsTitle')" :steps="STEPS" />

      <section v-reveal class="max-w-3xl space-y-3">
        <h2 class="text-2xl font-semibold tracking-tight text-slate-900">{{ t('tools.totp.whatTitle') }}</h2>
        <p class="text-[15px] leading-relaxed text-slate-600">{{ t('tools.totp.what1') }}</p>
        <p class="text-[15px] leading-relaxed text-slate-600">{{ t('tools.totp.what2') }}</p>
        <p class="text-[15px] leading-relaxed text-slate-600">{{ t('tools.totp.what3') }}</p>
      </section>

      <section v-reveal class="space-y-6">
        <div class="max-w-3xl space-y-3">
          <h2 class="text-2xl font-semibold tracking-tight text-slate-900">{{ t('tools.totp.safeTitle') }}</h2>
          <p class="text-[15px] leading-relaxed text-slate-600">{{ t('tools.totp.safe1') }}</p>
          <p class="text-[15px] leading-relaxed text-slate-600">{{ t('tools.totp.safe2') }}</p>
        </div>
        <ul class="grid gap-3 sm:grid-cols-3">
          <li v-for="item in FEATURES" :key="item.title" class="card flex min-w-0 items-start gap-3 p-4 sm:flex-col sm:gap-3 sm:p-5">
            <span class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-900/5 text-slate-600 ring-1 ring-slate-900/[0.06] ring-inset"><Icon :name="item.icon" class="size-4" /></span>
            <span class="min-w-0">
              <span class="block text-sm font-medium text-slate-900">{{ item.title }}</span>
              <span class="mt-0.5 block text-xs leading-relaxed text-slate-500">{{ item.text }}</span>
            </span>
          </li>
        </ul>
        <div class="space-y-3">
          <h3 class="text-base font-semibold text-slate-900">{{ t('tools.totp.verifyTitle') }}</h3>
          <ul class="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <li v-for="item in CHECKS" :key="item.title" class="flex min-w-0 items-start gap-2.5">
              <Icon :name="item.icon" class="mt-0.5 size-4 shrink-0 text-slate-500" />
              <span class="min-w-0 text-sm leading-relaxed text-slate-500">
                <span class="block font-medium text-slate-900">{{ item.title }}</span>{{ item.text }}
              </span>
            </li>
          </ul>
        </div>
      </section>

      <ToolsFaq :title="t('tools.totp.faqTitle')" :items="FAQ" />
    </template>
  </ToolShell>
</template>

<style scoped>
/* 密钥输入框：字大一点（手机上不到 16px 的输入框聚焦时页面会被放大），右边留出粘贴 / 清除按钮的位置 */
.otp-input :deep(textarea) {
  padding: 13px 88px 13px 14px;
  font-size: 16px;
  line-height: 1.5;
  letter-spacing: 0.03em;
  word-break: break-all;
}
.otp-input.has-value :deep(textarea) {
  padding-right: 48px;
}
.otp-input :deep(textarea::placeholder) {
  font-family: var(--font-sans);
  font-size: 14px;
  letter-spacing: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.otp-kbd {
  border-radius: 6px;
  padding: 1px 6px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--color-slate-500);
  background: color-mix(in srgb, var(--color-slate-900) 4%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-slate-900) 10%, transparent);
}

/* 复制成功：面板亮一下翠绿的边，数字变色 */
.otp-panel::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  background: rgb(16 185 129 / 0.06);
  box-shadow: inset 0 0 0 1.5px rgb(16 185 129 / 0.55);
  transition: opacity 0.5s ease;
}
.otp-panel.is-copied::after {
  opacity: 1;
  transition-duration: 0.12s;
}
.otp-code {
  transition: color 0.35s ease;
}
.otp-code.is-copied {
  color: var(--color-emerald-600);
}

/* 每一位各占一格：换码时旧的向上滑出、新的从下面滑入，只有变了的那几位动 */
.otp-digit {
  position: relative;
  display: inline-flex;
  justify-content: center;
  width: 0.62em;
  height: 1.15em;
  align-items: center;
  overflow: hidden;
}
.otp-roll-enter-active,
.otp-roll-leave-active {
  transition:
    transform 0.55s var(--ease-out-expo),
    opacity 0.3s ease;
  transition-delay: calc(var(--i, 0) * 35ms);
}
.otp-roll-leave-active {
  position: absolute;
}
.otp-roll-enter-from {
  transform: translateY(85%);
  opacity: 0;
}
.otp-roll-leave-to {
  transform: translateY(-85%);
  opacity: 0;
}

/* 面板里两种状态、提示文字、按钮图标的切换 */
.otp-swap-enter-active {
  transition:
    opacity 0.25s ease,
    transform 0.35s var(--ease-out-expo);
}
.otp-swap-leave-active {
  transition:
    opacity 0.12s ease,
    transform 0.12s ease;
}
.otp-swap-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.otp-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* 倒计时的圆环：pathLength 为 100，一个周期里从满到空 */
.otp-ring {
  stroke-dasharray: 100;
}
.otp-ring.is-live {
  animation: otp-ring linear infinite;
}
@keyframes otp-ring {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: 100;
  }
}
/* 最后几秒，秒数每跳一下弹一下 */
.otp-beat {
  display: inline-block;
  animation: otp-beat 0.5s var(--ease-out-expo);
}
@keyframes otp-beat {
  from {
    transform: scale(1.35);
  }
}
</style>
