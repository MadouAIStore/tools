<script setup lang="ts">
import { resetEventRoute, type ResetRound, type ResetTool } from '~/utils/ai-reset'
import { siteTimeZone } from '~/utils/site-time'

const props = defineProps<{ events: ResetRound[] }>()
const { t, locale } = useI18n()

const marks: Record<ResetTool, string> = { codex: 'brand:chatgpt', claude: 'brand:claude', gemini: 'brand:gemini' }
const stageIcons: Record<ResetRound['stage'], string> = {
  announced: 'lucide:clock-3',
  started: 'lucide:loader',
  completed: 'lucide:circle-check',
  issued: 'lucide:ticket-check',
  reported: 'lucide:megaphone',
}

const years = computed(() => {
  const zone = siteTimeZone()
  const year = new Intl.DateTimeFormat(locale.value, { year: 'numeric', timeZone: zone })
  const day = new Intl.DateTimeFormat(locale.value, { month: 'short', day: 'numeric', timeZone: zone })
  const time = new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone })
  const groups = new Map<string, { event: ResetRound; day: string; time: string }[]>()
  for (const event of props.events) {
    const date = new Date(event.announcedAt)
    const label = year.format(date)
    const row = { event, day: day.format(date), time: time.format(date) }
    const list = groups.get(label)
    if (list) list.push(row)
    else groups.set(label, [row])
  }
  return [...groups].map(([label, rows]) => ({ label, rows }))
})
</script>

<template>
  <div v-if="years.length" class="reset-history">
    <section v-for="group in years" :key="group.label" class="history-year" :aria-label="group.label">
      <header class="history-columns history-head">
        <h3 class="history-year-label">{{ group.label }}</h3>
        <span class="history-head-label">{{ t('aiReset.history.event') }}</span>
        <span class="history-head-label">{{ t('aiReset.audience') }}</span>
        <span class="history-head-label">{{ t('aiReset.history.stage') }}</span>
      </header>
      <ol>
        <li v-for="{ event, day, time } in group.rows" :key="event.id" class="history-item">
          <details class="history-details">
            <summary class="history-columns history-summary">
              <time :datetime="event.announcedAt" class="history-date">
                <span>{{ day }}</span>
                <span class="history-time">{{ time }}</span>
              </time>
              <span class="history-event">
                <Icon :name="marks[event.tool]" class="history-mark" :class="`mark-${event.tool}`" aria-hidden="true" />
                <span>{{ t(`aiReset.kind.${event.kind}`, { tool: t(`aiReset.names.${event.tool}`) }) }}</span>
              </span>
              <span class="history-scope">{{ event.audience[locale] }}</span>
              <span class="history-stage" :class="`stage-${event.stage}`">
                <Icon :name="stageIcons[event.stage]" class="size-3.5 shrink-0" aria-hidden="true" />
                {{ t(`aiReset.stage.${event.stage}`) }}
              </span>
              <Icon name="lucide:chevron-down" class="history-chevron" aria-hidden="true" />
            </summary>
            <div class="history-body">
              <p class="font-medium text-slate-800">{{ event.details[locale] }}</p>
              <p class="mt-2 text-sm text-slate-600"><span class="mr-2 font-medium">{{ t('aiReset.audience') }}</span>{{ event.audience[locale] }}</p>
              <blockquote v-if="event.excerpt" lang="en" class="mt-4 border-l-2 border-brand-300 pl-3 text-sm text-slate-600">
                {{ event.excerpt }}
              </blockquote>
              <div class="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-brand-700">
                <NuxtLink :to="resetEventRoute(event)" class="history-source">
                  <Icon name="lucide:ticket" class="size-4 shrink-0" aria-hidden="true" />
                  {{ t('aiReset.history.viewRound') }}
                </NuxtLink>
                <a :href="event.sourceUrl" target="_blank" rel="noopener noreferrer" class="history-source">
                  {{ t('aiReset.source', { name: event.sourceName }) }}
                  <Icon name="lucide:external-link" class="size-3.5 shrink-0" aria-hidden="true" />
                </a>
                <a v-if="event.scopeSourceUrl" :href="event.scopeSourceUrl" target="_blank" rel="noopener noreferrer" class="history-source">
                  {{ t('aiReset.scopeSource') }}
                  <Icon name="lucide:external-link" class="size-3.5 shrink-0" aria-hidden="true" />
                </a>
                <a v-if="event.forecast" :href="event.forecast.sourceUrl" target="_blank" rel="noopener noreferrer" class="history-source">
                  {{ t('aiReset.forecastSource') }}
                  <Icon name="lucide:external-link" class="size-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          </details>
        </li>
      </ol>
    </section>
    <p class="mt-3 text-xs leading-relaxed text-slate-600">{{ t('aiReset.announcedIn', { zone: siteTimeZone() }) }}</p>
  </div>
  <p v-else class="border-y border-line py-8 text-sm text-slate-600">{{ t('aiReset.empty') }}</p>
</template>

<style scoped>
.reset-history {
  container: reset-history / inline-size;
  --date-column: 5.5rem;
  --column-gap: clamp(.75rem, 2vw, 1.4rem);
}
.history-year + .history-year { margin-top: 2rem; }
.history-columns {
  display: grid;
  grid-template-columns: var(--date-column) minmax(0, 1.35fr) minmax(0, 1fr) 6.25rem 1rem;
  align-items: center;
  gap: .35rem var(--column-gap);
}
.history-head { padding: .6rem 0 .75rem; border-bottom: 2px solid var(--color-slate-800); }
.history-year-label { color: var(--color-slate-900); font: 600 1.25rem/1.4 var(--font-mono); letter-spacing: -.04em; }
.history-head-label { font-size: .8125rem; font-weight: 500; color: var(--color-slate-600); }
.history-item { border-bottom: 1px solid var(--color-line); }
.history-summary { padding: 1rem 0; cursor: pointer; list-style: none; }
.history-summary::-webkit-details-marker { display: none; }
.history-summary:focus-visible, .history-source:focus-visible { outline-offset: .2rem; }
.history-date { display: flex; flex-direction: column; font-variant-numeric: tabular-nums; color: var(--color-slate-800); font-size: .9375rem; font-weight: 600; }
.history-time { font: 400 .75rem/1.6 var(--font-mono); color: var(--color-slate-600); }
.history-event { display: flex; align-items: center; gap: .6rem; color: var(--color-slate-900); font-weight: 600; line-height: 1.4; }
.history-summary:hover .history-event { text-decoration: underline; text-underline-offset: .22em; }
.history-mark { width: 1.4rem; height: 1.4rem; flex: none; }
.mark-gemini { color: var(--color-brand-600); }
.history-scope { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: .8125rem; line-height: 1.45; color: var(--color-slate-600); }
.history-stage { display: inline-flex; width: fit-content; align-items: center; gap: .35rem; white-space: nowrap; font-size: .8125rem; font-weight: 600; }
.stage-announced { color: var(--color-amber-700); }
.stage-started { color: var(--color-brand-700); }
.stage-issued, .stage-completed { color: var(--color-emerald-700); }
.stage-reported { color: var(--color-slate-700); }
.history-chevron { width: 1rem; height: 1rem; color: var(--color-slate-600); }
.history-details[open] .history-chevron { transform: rotate(180deg); }
.history-body { padding: 0 1.25rem 1.5rem calc(var(--date-column) + var(--column-gap)); max-width: 51rem; line-height: 1.65; overflow-wrap: anywhere; }
.history-source { display: inline-flex; align-items: center; gap: .35rem; }
.history-source:hover { text-decoration: underline; }
@container reset-history (max-width: 40rem) {
  .history-head { display: block; padding-bottom: .45rem; }
  .history-head-label, .history-scope { display: none; }
  .history-summary {
    grid-template-columns: minmax(0, 1fr) max-content 1rem;
    grid-template-areas: 'event stage toggle' 'date date toggle';
    column-gap: .55rem;
    padding: .9rem 0;
  }
  .history-event { grid-area: event; gap: .45rem; }
  .history-mark { width: 1.2rem; height: 1.2rem; }
  .history-date { grid-area: date; flex-direction: row; align-items: baseline; gap: .45rem; padding-left: 1.65rem; font-size: .8rem; font-weight: 400; }
  .history-stage { grid-area: stage; font-size: .75rem; gap: .25rem; }
  .history-chevron { grid-area: toggle; }
  .history-body { padding: 0 0 1.1rem 1.65rem; }
}
</style>
