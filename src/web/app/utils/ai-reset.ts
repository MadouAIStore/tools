import type { Locale } from '~/i18n'

export type ResetTool = 'codex' | 'claude' | 'gemini'

// 来源和旧链接一直用 codex。新分享链接跟页面上的产品名一致，两种写法指向同一轮。
export const resetToolParam = (tool: ResetTool) => tool === 'codex' ? 'chatgpt' : tool
export const resetEventParam = (id: string) => id.replace(/^codex-/, 'chatgpt-')
export const resetEventRoute = (event: ResetEvent) => ({
  path: '/tools/ai-reset',
  query: { tool: resetToolParam(event.tool), event: resetEventParam(event.id) },
  hash: '#reset-ticket',
})

export interface ResetEvent {
  id: string
  tool: ResetTool
  announcedAt: string
  kind: 'reset' | 'credit'
  stage: 'announced' | 'started' | 'completed' | 'issued' | 'reported'
  audience: Record<Locale, string>
  details: Record<Locale, string>
  sourceUrl: string
  sourceName: string
  scopeSourceUrl?: string
  excerpt?: string
  expectedBy?: string
}

export interface ResetFeed {
  events: ResetEvent[]
  sources: { tool: ResetTool; checkedAt: string | null; stale: boolean }[]
  intervalMinutes: number
}

export interface ResetRound extends ResetEvent {
  forecast?: Pick<ResetEvent, 'id' | 'sourceUrl'>
}

export function findResetRound(rounds: ResetRound[], id: string) {
  const param = resetEventParam(id)
  return rounds.find(round => resetEventParam(round.id) === param
    || (round.forecast && resetEventParam(round.forecast.id) === param))
}

const globalCodex = { 'zh-CN': '全球重置，公告未逐项列明套餐', en: 'Global reset. The announcement did not list individual plans.' }
const antigravity = { 'zh-CN': '所有 Antigravity 用户', en: 'All Antigravity users' }
const decemberCodexSource = 'https://x.com/thsottiaux/status/2127987172976529572'

// 自动同步上线前收录的历史详情。有些公告同一帖里先确认上一轮完成、再预告下一轮。
const initialEvents: ResetEvent[] = [
  {
    id: 'codex-2026-12-02-next',
    // 发帖时是美西 12 月 1 日晚。原帖给的是次日结束前的预计窗口。
    expectedBy: '2026-12-03T08:00:00Z',
    excerpt: 'Tomorrow, we reset again. […] EOD and not a specific time',
    tool: 'codex',
    announcedAt: '2026-12-02T12:44:00+08:00',
    kind: 'reset',
    stage: 'announced',
    audience: globalCodex,
    details: {
      'zh-CN': '团队预告下一轮会在美西时间 12 月 2 日结束前进行，具体时刻待定。',
      en: 'The team planned another reset by the end of December 2, Pacific time. The exact time was left open.',
    },
    sourceUrl: decemberCodexSource,
    sourceName: 'Tibo',
  },
  {
    id: 'codex-2026-12-02-complete',
    excerpt: 'Took a while longer to propagate, but all done.',
    tool: 'codex',
    announcedAt: '2026-12-02T12:44:00+08:00',
    kind: 'reset',
    stage: 'completed',
    audience: globalCodex,
    details: {
      'zh-CN': '上一轮全球额度重置已完成。团队确认本次分批生效所用的时间比预期长。',
      en: 'The previous worldwide reset finished rolling out. The team said it took longer than expected to reach everyone.',
    },
    sourceUrl: decemberCodexSource,
    sourceName: 'Tibo',
  },
  {
    id: 'gemini-2026-12-01',
    excerpt: 'Resetting Gemini quota on AGY for all users',
    tool: 'gemini',
    announcedAt: '2026-12-01T14:19:00+08:00',
    kind: 'reset',
    stage: 'started',
    audience: antigravity,
    details: {
      'zh-CN': 'Antigravity 调整模型列表时，团队宣布开始重置所有用户在该工具内的 Gemini 额度。',
      en: 'The team began resetting Gemini quotas in Antigravity alongside changes to its model picker.',
    },
    sourceUrl: 'https://x.com/_mohansolo/status/2127648858826223888',
    sourceName: 'Varun Mohan',
  },
  {
    id: 'codex-2026-11-26',
    tool: 'codex',
    announcedAt: '2026-11-26T15:26:00+08:00',
    kind: 'credit',
    stage: 'issued',
    audience: { 'zh-CN': 'Go、Plus、Pro、Business', en: 'Go, Plus, Pro, and Business' },
    details: {
      'zh-CN': '针对 GPT-6.2 用量计费修正的补偿重置卡已开放使用，每个符合条件的账号可获得一次重置。',
      en: 'A one-time reset credit became available to eligible accounts following the GPT-6.2 usage billing correction.',
    },
    sourceUrl: 'https://x.com/thsottiaux/status/2125853628250599730',
    sourceName: 'Tibo',
    scopeSourceUrl: 'https://x.com/thsottiaux/status/2125784147889393806',
  },
  {
    id: 'gemini-2026-11-26',
    tool: 'gemini',
    announcedAt: '2026-11-26T15:19:00+08:00',
    kind: 'reset',
    stage: 'started',
    audience: antigravity,
    details: {
      'zh-CN': '团队宣布为 Antigravity 用户启动感恩节 Gemini 额度重置。',
      en: 'The team announced a Thanksgiving reset of Gemini quotas in Antigravity.',
    },
    sourceUrl: 'https://x.com/_mohansolo/status/2125851902009311306',
    sourceName: 'Varun Mohan',
  },
  {
    id: 'claude-2026-11-11',
    excerpt: "We've given all Pro, Max, Ultra, and Team users one free full reset, across all models and limits.",
    tool: 'claude',
    announcedAt: '2026-11-11T05:59:00+08:00',
    kind: 'credit',
    stage: 'issued',
    audience: { 'zh-CN': 'Pro、Max、Ultra、Team', en: 'Pro, Max, Ultra, and Team' },
    details: {
      'zh-CN': '用户获得一次覆盖所有模型和限额的完整重置，可在美西时间 12 月 10 日 14 时前使用。',
      en: 'Each eligible user received one full reset across all models and limits, redeemable before 2 p.m. Pacific time on December 10.',
    },
    sourceUrl: 'https://x.com/ClaudeDevs/status/2120275296637321476',
    sourceName: 'ClaudeDevs',
  },
  {
    id: 'claude-2026-11-10',
    tool: 'claude',
    announcedAt: '2026-11-10T03:04:00+08:00',
    kind: 'credit',
    stage: 'issued',
    audience: { 'zh-CN': 'Ultra、Team Premium、Pro、Team Standard', en: 'Ultra, Team Premium, Pro, and Team Standard' },
    details: {
      'zh-CN': 'Fable 5.2 发布期间，Ultra 和 Team Premium 按订阅时长获得一至三次 Fable 重置。Pro 和 Team Standard 在试用期间获得一次。',
      en: 'With the Fable 5.2 release, Ultra and Team Premium received one to three Fable resets based on subscription length. Pro and Team Standard received one during the trial.',
    },
    sourceUrl: 'https://x.com/ClaudeDevs/status/2119868704544711108',
    sourceName: 'ClaudeDevs',
  },
]

// 同一帖可同时结束上一轮、预告下一轮。只关联已核对的预告和确认，不按排列顺序或预计时间配对。
const confirmedForecasts = new Map([
  ['codex-2026-12-02-complete', 'codex-2127647342405054646-reset-announced'],
  ['codex-2128395632465576043-reset-completed', 'codex-2026-12-02-next'],
])

export function mergedResetEvents(updates: ResetEvent[] = []): ResetRound[] {
  const announcement = (event: ResetEvent) => `${event.tool}|${event.sourceUrl.split('/').at(-1)}|${event.kind}`
  const curated = new Set(initialEvents.map(announcement))
  const rounds = new Map<string, ResetRound>()
  for (const event of [...initialEvents, ...updates.filter(event => !curated.has(announcement(event)))]) rounds.set(event.id, event)
  for (const [confirmationId, forecastId] of confirmedForecasts) {
    const confirmation = rounds.get(confirmationId)
    const forecast = rounds.get(forecastId)
    if (!confirmation || !forecast) continue
    rounds.set(confirmationId, {
      ...confirmation, audience: forecast.audience,
      forecast: { id: forecast.id, sourceUrl: forecast.sourceUrl },
    })
    rounds.delete(forecastId)
  }
  return [...rounds.values()].sort((left, right) => Date.parse(right.announcedAt) - Date.parse(left.announcedAt))
}
