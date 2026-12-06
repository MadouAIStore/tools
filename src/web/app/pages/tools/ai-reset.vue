<script setup lang="ts">
import { findResetRound, mergedResetEvents, resetEventRoute, resetToolParam, type ResetFeed, type ResetTool } from '~/utils/ai-reset'
import { siteTimeZone } from '~/utils/site-time'
import { absoluteUrl } from '~/utils/url'

const route = useRoute()
const router = useRouter()
const origin = useSiteOrigin()
const { t, locale } = useI18n()
const filters = ['all', 'codex', 'claude', 'gemini'] as const satisfies readonly ('all' | ResetTool)[]
const icons = { all: 'lucide:layers-2', codex: 'brand:chatgpt', claude: 'brand:claude', gemini: 'brand:gemini' } as const
const selected = computed(() => route.query.tool === 'chatgpt' ? 'codex' : filters.find(tool => tool === route.query.tool) ?? 'all')
const filterRoute = (tool: typeof filters[number]) => ({ path: '/tools/ai-reset', query: tool === 'all' ? {} : { tool: resetToolParam(tool) } })
const { data, error, refresh } = await useAsyncData('ai-reset-feed', () => api<ResetFeed>('/shop/tools/ai-resets'))
if (import.meta.server && error.value && !data.value) setResponseStatus(useRequestEvent()!, 503)
const feed = shallowRef(data.value)
watch(data, snapshot => { if (snapshot) feed.value = snapshot })
const history = computed(() => mergedResetEvents(feed.value?.events))
const events = computed(() => selected.value === 'all' ? history.value : history.value.filter(event => event.tool === selected.value))
const linkedId = computed(() => typeof route.query.event === 'string' ? route.query.event : undefined)
const current = computed(() => linkedId.value
  ? findResetRound(events.value, linkedId.value)
  : events.value[0])
const shareUrl = computed(() => {
  const event = current.value
  if (!event) return ''
  const { href } = router.resolve(resetEventRoute(event))
  return absoluteUrl(origin.value, href)
})
const sources = computed(() => (feed.value?.sources ?? []).filter(source => selected.value === 'all' || source.tool === selected.value))
const checkedFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short', timeZone: siteTimeZone() }))
const syncLabel = computed(() => {
  if (error.value || sources.value.some(source => source.stale && source.checkedAt)) return 'aiReset.delayed'
  if (!sources.value.length || sources.value.some(source => !source.checkedAt)) return 'aiReset.pending'
  return 'aiReset.live'
})

// 页面轮询只读站内数据库；切回标签页时补读后台已经收录的新公告。
let timer: ReturnType<typeof setInterval> | undefined
function refreshVisible() {
  if (document.visibilityState === 'visible') void refresh({ dedupe: 'defer' })
}
onMounted(() => {
  timer = setInterval(refreshVisible, 60_000)
  document.addEventListener('visibilitychange', refreshVisible)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', refreshVisible)
})

useHead({ title: () => t('aiReset.title') })
useSeoMeta({ description: () => t('aiReset.subtitle') })
</script>

<template>
  <ToolShell class="reset-page" tool="ai-reset" bare icon="lucide:rotate-ccw" :title="t('aiReset.title')" :description="t('aiReset.subtitle')" :privacy="t('aiReset.privacy')">
    <template #header>
      <header>
        <div class="flex items-center justify-between gap-4">
          <NuxtLink to="/tools" class="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900">
            <Icon name="lucide:chevron-left" class="size-4" aria-hidden="true" />{{ t('tools.all') }}
          </NuxtLink>
          <details class="relative z-10">
            <summary class="sync-switch flex cursor-pointer items-center gap-2 rounded-full border border-line bg-panel px-3 py-1.5 text-xs font-medium text-slate-700">
              <span class="size-2 rounded-full" :class="syncLabel === 'aiReset.live' ? 'bg-emerald-600' : 'bg-amber-600'" aria-hidden="true" />
              {{ t(syncLabel) }}<Icon name="lucide:chevron-down" class="size-3.5" aria-hidden="true" />
            </summary>
            <div class="absolute top-full right-0 mt-2 w-64 max-w-[78vw] rounded-2xl border border-line bg-panel p-4 text-sm text-slate-700 shadow-md">
              <p v-if="feed" class="font-medium">{{ t('aiReset.interval', { minutes: feed.intervalMinutes }) }}</p>
              <p v-if="error" class="mt-1">{{ t('aiReset.unavailable') }}</p>
              <ul v-else class="mt-2 space-y-2" :aria-label="t('aiReset.syncStatus')">
                <li v-for="source in sources" :key="source.tool">
                  <b class="block font-semibold text-slate-800">{{ t(`aiReset.names.${source.tool}`) }}</b>
                  {{ source.checkedAt
                    ? t(source.stale ? 'aiReset.retrySince' : 'aiReset.checked', { time: checkedFormat.format(new Date(source.checkedAt)) })
                    : t('aiReset.awaiting') }}
                </li>
              </ul>
            </div>
          </details>
        </div>
        <h1 class="mt-5 text-[clamp(2.3rem,5vw,3.75rem)] leading-tight font-semibold tracking-tight text-slate-900">{{ t('aiReset.title') }}</h1>
        <p class="mt-2 max-w-2xl text-base leading-relaxed text-slate-600">{{ t('aiReset.subtitle') }}</p>
        <nav class="source-tabs mt-5 sm:mt-7" :aria-label="t('aiReset.filters')">
          <NuxtLink v-for="tool in filters" :key="tool" :to="filterRoute(tool)" :aria-current="selected === tool ? 'page' : undefined"
            class="source-tab" :class="{ active: selected === tool }">
            <Icon :name="icons[tool]" class="size-4.5 shrink-0 sm:size-5" :class="{ 'text-brand-600': tool === 'gemini' }" aria-hidden="true" />
            {{ t(`aiReset.names.${tool}`) }}
          </NuxtLink>
        </nav>
      </header>
    </template>

    <section id="reset-ticket" class="scroll-mt-20" :aria-label="t('aiReset.timeline')">
      <div v-if="linkedId" class="mb-3 flex items-center justify-between gap-3 text-sm">
        <p v-if="!current" role="status" class="text-slate-600">{{ t('aiReset.missingRound') }}</p>
        <NuxtLink :to="filterRoute(selected)" class="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
          <Icon name="lucide:rotate-ccw" class="size-4" aria-hidden="true" />{{ t('aiReset.returnLatest') }}
        </NuxtLink>
      </div>
      <ToolsResetTicket v-if="current" :event="current" :share-url="shareUrl" />
      <p v-else-if="!linkedId" class="py-4 text-slate-600">{{ t('aiReset.empty') }}</p>
    </section>
    <section class="pt-5 sm:pt-7" aria-labelledby="reset-history">
      <h2 id="reset-history" class="mb-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{{ t('aiReset.archiveTitle') }}</h2>
      <ToolsResetHistory :events="events" />
    </section>
  </ToolShell>
</template>

<style scoped>
.reset-page { max-width: 64rem; }
.sync-switch { list-style: none; }
.sync-switch::-webkit-details-marker { display: none; }
.source-tabs {
  display: inline-flex;
  padding: .25rem;
  gap: .125rem;
  border-radius: .875rem;
  background: var(--color-slate-100);
}
.source-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .5rem;
  padding: .65rem 1.1rem;
  border-radius: .65rem;
  color: var(--color-slate-600);
  font-size: .94rem;
  font-weight: 550;
}
.source-tab:hover, .source-tab.active { color: var(--color-slate-900); }
.source-tab.active {
  background: var(--color-panel);
  box-shadow: 0 0 0 1px var(--color-line), 0 1px 3px rgb(0 0 0 / .10);
}
@media (max-width: 35rem) {
  .source-tabs { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); }
  .source-tab { flex-direction: column; gap: .3rem; padding: .45rem .1rem; font-size: .75rem; }
}
</style>
