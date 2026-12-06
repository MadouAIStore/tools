<script setup lang="ts">
import type { ResetRound } from '~/utils/ai-reset'
import { siteTimeZone } from '~/utils/site-time'

const props = defineProps<{ event: ResetRound; shareUrl: string }>()
const { locale, t } = useI18n()
const toolIcon = { codex: 'brand:chatgpt', claude: 'brand:claude', gemini: 'brand:gemini' } as const
const title = computed(() => t(`aiReset.kind.${props.event.kind}`, { tool: t(`aiReset.names.${props.event.tool}`) }))
const deadline = computed(() => {
  if (props.event.stage !== 'announced' || !props.event.expectedBy) return null
  const value = Date.parse(props.event.expectedBy)
  return Number.isFinite(value) ? value : null
})
const date = computed(() => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short', timeZone: siteTimeZone() }))
const clock = computed(() => new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: siteTimeZone() }))
const published = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short', timeZone: siteTimeZone() }).format(new Date(props.event.announcedAt)))
const zoneName = computed(() => siteTimeZone() === 'Asia/Shanghai' ? t('aiReset.ticket.beijing') : siteTimeZone())

// 首屏以公告里的绝对时间为准，水合后才启动倒计时。切换工具或到期就清掉旧计时器。
const now = shallowRef<number | null>(null)
let stopClock: (() => void) | undefined
onMounted(() => {
  stopClock = watch(deadline, (end, _previous, onCleanup) => {
    if (end === null) return
    const cutoff = end
    let timer: ReturnType<typeof setTimeout> | undefined
    function tick() {
      now.value = Date.now()
      const remaining = cutoff - now.value
      if (remaining > 0) timer = setTimeout(tick, remaining % 60_000 || 60_000)
    }
    tick()
    onCleanup(() => clearTimeout(timer))
  }, { immediate: true })
})
onBeforeUnmount(() => stopClock?.())

const remaining = computed(() => {
  if (deadline.value === null || now.value === null) return ''
  const minutes = Math.ceil((deadline.value - now.value) / 60_000)
  if (minutes <= 0) return t('aiReset.ticket.pendingConfirmation')
  const hours = Math.floor(minutes / 60)
  const duration = hours >= 24
    ? t('aiReset.ticket.daysHours', { days: Math.floor(hours / 24), hours: hours % 24 })
    : hours ? t('aiReset.ticket.hoursMinutes', { hours, minutes: minutes % 60 }) : t('aiReset.ticket.minutes', { count: minutes })
  return t('aiReset.ticket.remaining', { duration })
})
const headline = computed(() => {
  if (props.event.stage === 'announced') return t(props.event.kind === 'credit' ? 'aiReset.ticket.creditPlanned' : 'aiReset.ticket.resetPlanned')
  if (props.event.stage === 'started') return t(props.event.kind === 'credit' ? 'aiReset.ticket.creditsRollingOut' : 'aiReset.ticket.resetStarted')
  return t(`aiReset.stage.${props.event.stage}`)
})
</script>

<template>
  <article class="reset-ticket" :aria-label="title">
    <div class="ticket-face">
      <Icon name="lucide:rotate-ccw" class="ticket-relief" aria-hidden="true" />
      <div class="relative flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Icon :name="toolIcon[event.tool]" class="size-5 shrink-0 text-[#eeedff]" aria-hidden="true" />
        <h2 class="text-lg leading-snug font-semibold tracking-tight text-white sm:text-xl">
          {{ title }}
        </h2>
        <span v-if="deadline !== null" class="ticket-stage">{{ t(`aiReset.stage.${event.stage}`) }}</span>
      </div>

      <div class="ticket-fact">
        <p class="text-sm font-medium text-[#d8ddff]">{{ deadline !== null ? t('aiReset.ticket.expected', { zone: zoneName }) : t('aiReset.ticket.status') }}</p>
        <time v-if="deadline !== null" :datetime="event.expectedBy" class="ticket-headline ticket-deadline">
          <span>{{ date.format(deadline) }}</span>
          <span class="ticket-hour">{{ clock.format(deadline) }}</span>
        </time>
        <p v-else class="ticket-headline">{{ headline }}</p>
        <p v-if="deadline !== null" class="ticket-countdown">
          <template v-if="remaining">
            <Icon name="lucide:clock-3" class="size-4 shrink-0" aria-hidden="true" />
            {{ remaining }}
          </template>
        </p>
      </div>
      <p class="ticket-published">
        {{ t('aiReset.ticket.published') }}
        <time :datetime="event.announcedAt">{{ published }}</time>
      </p>
    </div>

    <div class="ticket-stub">
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p class="text-base font-semibold tracking-tight text-slate-900">
          <span class="mr-1 text-sm font-normal text-slate-600">{{ t('aiReset.ticket.publisher') }}</span>
          {{ event.sourceName }}
        </p>

      </div>
      <p class="mt-4 text-base leading-relaxed text-slate-800">{{ event.details[locale] }}</p>
      <blockquote v-if="event.excerpt" lang="en" class="ticket-quote">{{ event.excerpt }}</blockquote>
      <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <a :href="event.sourceUrl" target="_blank" rel="noopener noreferrer" class="ticket-source" :aria-label="t('aiReset.source', { name: event.sourceName })">
          {{ t('aiReset.ticket.original') }}<Icon name="lucide:arrow-up-right" class="size-3.5 shrink-0" aria-hidden="true" />
        </a>
        <a v-if="event.forecast" :href="event.forecast.sourceUrl" target="_blank" rel="noopener noreferrer" class="ticket-source">
          {{ t('aiReset.forecastSource') }}<Icon name="lucide:arrow-up-right" class="size-3.5 shrink-0" aria-hidden="true" />
        </a>
        <CopyButton :text="shareUrl" :label="t('aiReset.ticket.copyLink')" />
      </div>
      <div class="ticket-audience">
        <span class="text-sm font-medium text-slate-600">{{ t('aiReset.audience') }}</span>
        <p class="mt-1 text-sm leading-relaxed text-slate-800">{{ event.audience[locale] }}</p>
        <a v-if="event.scopeSourceUrl" :href="event.scopeSourceUrl" target="_blank" rel="noopener noreferrer" class="ticket-source mt-2">
          {{ t('aiReset.scopeSource') }}<Icon name="lucide:arrow-up-right" class="size-3.5 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </div>
  </article>
</template>

<style scoped>
.reset-ticket {
  --notch: .625rem;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  overflow: hidden;
  isolation: isolate;
  border-radius: 1.375rem;
}
.ticket-face {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
  padding: clamp(1.5rem, 3.6vw, 2.65rem);
  overflow: hidden;
  background: linear-gradient(120deg, #303572, #38478e 60%, #525da6);
}
.ticket-relief {
  position: absolute;
  right: -1.6rem;
  bottom: -3.25rem;
  width: 11rem;
  height: 11rem;
  transform: rotate(-20deg);
  color: rgb(231 232 255 / .075);
  pointer-events: none;
}
.ticket-stage {
  border: 1px solid rgb(228 230 255 / .48);
  border-radius: 2rem;
  padding: .15rem .6rem;
  color: #f1f2ff;
  font-size: .75rem;
  font-weight: 550;
}
.ticket-fact { position: relative; margin-block: 1.65rem 1.4rem; }
.ticket-headline {
  margin-top: .25rem;
  color: #fff;
  font-size: clamp(2.7rem, 4.8vw, 4.3rem);
  font-weight: 600;
  letter-spacing: -.055em;
  line-height: 1.12;
  overflow-wrap: anywhere;
}
.ticket-deadline { display: flex; flex-wrap: wrap; align-items: baseline; gap: .1em .26em; }
.ticket-hour { font-variant-numeric: tabular-nums; color: #dfddff; }
.ticket-countdown {
  display: flex;
  align-items: center;
  gap: .45rem;
  min-height: 1.45rem;
  margin-top: .65rem;
  color: #f2f3ff;
  font-size: .875rem;
  font-variant-numeric: tabular-nums;
}
.ticket-published { position: relative; color: #dce1ff; font-size: .8125rem; line-height: 1.5; }
.ticket-published time { margin-inline-start: .4rem; }
.ticket-stub {
  position: relative;
  min-width: 0;
  padding: clamp(1.5rem, 3.1vw, 2.4rem);
  border: 1px solid var(--color-line);
  border-inline-start: 1px dashed color-mix(in srgb, var(--color-slate-500) 55%, transparent);
  border-radius: 0 1.375rem 1.375rem 0;
  background: var(--color-panel);
  overflow-wrap: anywhere;
}
.ticket-stub::before, .ticket-stub::after {
  content: '';
  position: absolute;
  z-index: 1;
  left: calc(0px - var(--notch));
  width: calc(2 * var(--notch));
  height: calc(2 * var(--notch));
  border-radius: 50%;
  background: var(--color-surface);
  pointer-events: none;
}
.ticket-stub::before { top: calc(0px - var(--notch)); }
.ticket-stub::after { bottom: calc(0px - var(--notch)); }
.ticket-source {
  display: inline-flex;
  align-items: center;
  gap: .25rem;
  color: var(--color-brand-700);
  font-size: .875rem;
  font-weight: 600;
}
.ticket-source:hover { text-decoration: underline; }
.ticket-quote {
  margin-block-start: .75rem;
  padding-inline-start: .75rem;
  border-inline-start: 2px solid var(--color-brand-200);
  color: var(--color-slate-600);
  font-size: .875rem;
  line-height: 1.55;
}
.ticket-audience { margin-top: 1.25rem; padding-top: .8rem; border-top: 1px solid var(--color-line); }
@media (max-width: 44rem) {
  .reset-ticket { grid-template-columns: minmax(0, 1fr); }
  .ticket-face, .ticket-stub { padding: 1.4rem 1.35rem; }
  .ticket-stub { border-radius: 0 0 1.375rem 1.375rem; border: 1px solid var(--color-line); border-top: 1px dashed var(--color-slate-400); }
  .ticket-stub::before, .ticket-stub::after { top: calc(0px - var(--notch)); bottom: auto; }
  .ticket-stub::after { right: calc(0px - var(--notch)); left: auto; }
  .ticket-fact { margin-block: 1.1rem; }
  .ticket-headline { font-size: clamp(2.45rem, 8vw, 3.4rem); }
}
</style>
