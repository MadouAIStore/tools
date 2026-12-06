import { resetDeadline } from './deadline.ts'

export const RESET_AUTHORS = { codex: 'thsottiaux', claude: 'ClaudeDevs', gemini: '_mohansolo' } as const
export type ResetTool = keyof typeof RESET_AUTHORS

export interface OfficialResetPost {
  tool: ResetTool
  id: string
  text: string
  author: string
  announcedAt: string
  url: string
}

interface Localized {
  'zh-CN': string
  en: string
}

export interface ResetEvent {
  id: string
  tool: ResetTool
  announcedAt: string
  expectedBy?: string
  kind: 'reset' | 'credit'
  stage: 'announced' | 'started' | 'completed' | 'issued' | 'reported'
  details: Localized
  audience: Localized
  sourceUrl: string
  sourceName: string
  excerpt?: string
  scopeSourceUrl?: string
}

type Kind = ResetEvent['kind']
type Stage = ResetEvent['stage']
const SOURCE_NAMES: Record<ResetTool, string> = { codex: 'Tibo', claude: 'ClaudeDevs', gemini: 'Varun Mohan' }
const PRODUCTS: Record<ResetTool, RegExp> = { codex: /\b(?:OpenAI|Codex|ChatGPT)\b/i, claude: /\b(?:Anthropic|Claude(?: Code)?)\b/i, gemini: /\b(?:Google|Gemini|AGY|Antigravity)\b/i }
const PLAN = String.raw`(?:Team (?:Standard|Premium)|Business Premium|Plus|Pro|Ultra|Max|Go|Business|Team|Enterprise|Edu|Free)`
const PLAN_LIST = `${PLAN}(?:(?:,\\s*(?:(?:and|or)\\s+)?|\\s+(?:and|or)\\s+)${PLAN})*`
const ELIGIBILITY_LEAD = new RegExp(`^\\s*if you(?:'re| are) on (?:${PLAN_LIST}),\\s*(?=your reset is (?:available|ready))`, 'i')
const PLAN_RECIPIENTS = new RegExp(`(?:\\b(?:for|to|on) (?:everyone on |all |the )?(?:ChatGPT |Claude )?(${PLAN_LIST})\\b|\\b(${PLAN_LIST}) (?:plans?|subscribers?|users?|customers?|members?|teams?|get|receive)\\b)`)

// 只收正在对外发布的团队公告。用户问答、假设、日常周期与操作教程都可能用完全相同的额度词汇。
const IGNORED = [
  /^\s*(?:once|when|as soon as)\b[^,]*\breset is (?:all )?done\b/i,
  // 疑问、设想、间接引述或用户反馈。
  /[?？]|\b(?:if|whether|might|maybe|rumou?rs?|suppose|hypothetical|apparently|reportedly|according to|someone (?:said|says)|(?:he|she|they|users?) (?:said|says|asked|reported)|(?:a user|a customer|a subscriber|they|another team) (?:claims?|wants?|expects?|confirmed|announced|asked|reported|says?)|we (?:heard|wonder|hope)|they(?:'ve| have| will) (?:just |also )?(?:reset|issued)|avoid(?:ed|ing)?|decided against|should (?:we |be )?reset)\b/i,
  // 操作说明和产品自己的固定恢复周期。
  /\b(?:how to|when (?:your|my|their)|support ticket|(?:reset|resets) (?:button|setting|controls?|feature|documentation)|you (?:can|could|should|need to) reset|manually reset|my (?:usage |rate )?(?:limits?|quota)|every (?:\d+ |few )?(?:minutes?|hours?|days?|weeks?|months?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|each (?:day|week|month)|reset (?:window|schedule)|regularly|automatically resets?|next billing cycle)\b/i,
  // 别的重置对象与 API 逐请求限流。
  /\b(?:passwords?|credentials?|api keys?|preferences?|configuration|factory settings|429|api (?:rate |usage )?(?:limits?|quotas?)|rate[- ]limit headers?|retry-after|per[- ](?:minute|request)|requests? per minute)\b/i,
  // 否定的是重置或发放动作。句子末尾的「not at a specific time」不否定动作本身。
  /\b(?:not|never|no|won't|cannot|can't|aren't|isn't|don't|didn't|haven't|hasn't|without|unlikely) (?:\S+ ){0,4}(?:reset\w*|issu\w*|grant\w*|giv\w*|roll\w*|add\w*)\b|\b(?:cancelled|canceled|postponed)\b|\b(?:resets?|credits?) (?:are |is |will be )?(?:not|never) (?:available|online|coming|happening|issued|granted|going|scheduled)\b/i,
]
const CREDIT = /\b(?:banked resets?|reset (?:credits?|cards?)|redeemable resets?)\b|\b(?:getting|gets?|giving|granting|receiv(?:e|ed|ing)|granted|given)\b.{0,65}\b(?:one|a|\d+|two|three) (?:(?:full|free|additional|extra|Fable|Opus|Sonnet) ){0,2}resets?\b|\b(?:giving|granting)\b.{0,60}\busers (?:Fable|Opus|Sonnet) resets?\b/i
const RESET = /\breset(?:ting|s)?\b.{0,50}\b(?:quotas?|(?:usage|rate|weekly|daily|session|5[- ]hour) limits?|usage allowance|limits for (?:all|everyone))\b|\b(?:quotas?|(?:usage|rate|weekly|daily|session|5[- ]hour) limits?|usage allowance)\b.{0,35}\breset(?:s|ting)?\b/i
const FUTURE = /\b(?:tomorrow|will|we'll|plan(?:ning)? to|scheduled|upcoming|going to|next (?:week|round|reset))\b/i
const FUTURE_ACTION = /\b(?:will|we'll|going to|plan(?:ning)? to) (?:be |have |also |soon |just ){0,2}(?:reset\w*|giv\w*|grant\w*|issu\w*|add\w*|distribut\w*|send\w*|roll\w*|provid\w*)\b/i
const COMPLETE = /\b(?:all done|completed?|finished|has rolled out|have rolled out|(?:have|has|had|were|was|been|already|just|we've|we had|we just|it's|are now) (?:all |been |just |also )?reset|we reset .{0,55}(?:yesterday|earlier))\b/i
// 独立陈述，或团队在自己的公告中确认。附带条件、否定和转述的句子不能凭结尾的 done 判定。
const QUOTA_RESET_DONE = /^(?:(?:we(?:'ve| have)?|my dot) (?:just )?confirmed (?:that )?)?(?:(?:the|our) )?(?:(?:Codex|ChatGPT|Claude Code|Gemini) )?(?:quota|usage (?:quota|limit)|(?:weekly|daily|rate|session) limit) reset is (?:all )?done[.!]?$/i
const ISSUED = /\b(?:available|online|issued|received|granted|given|credited|added|got|can (?:redeem|claim)|have .{0,45} for you|gets?|each get)\b/i
const STARTED = /\b(?:resetting|rolling out|being (?:reset|issued)|started|starting|giving|granting|receiving|sending out|are getting)\b/i

function localized(zh: string, en: string): Localized {
  return { 'zh-CN': zh, en }
}

function kindOf(clause: string, tool: ResetTool): Kind | undefined {
  // 「如果你是 Pro 用户，现在可以领」限定领取资格，和「如果未来重置」不同。
  if (IGNORED.some(pattern => pattern.test(clause.replace(ELIGIBILITY_LEAD, '')))) return
  if (!PRODUCTS[tool].test(clause) && Object.values(PRODUCTS).some(pattern => pattern.test(clause))) return
  if (tool === 'claude' && /\byour reset is (?:available|ready)\b.{0,75}\bsettings\b/i.test(clause)) return 'credit'
  if (CREDIT.test(clause)) return 'credit'
  if (RESET.test(clause)) return 'reset'
  if (tool === 'codex' && /\b(?:global reset|reset (?:all|everyone's) (?:Codex )?limits)\b/i.test(clause)) return 'reset'
  if (/\b(?:Codex|Claude Code|Gemini) (?:usage )?limits\b/i.test(clause) && /\breset(?:s|ting)?\b/i.test(clause)) return 'reset'
  // Codex 团队用「we reset again」简写下一轮；只有明确的团队主语及时间语境时才按额度收录。
  if (tool === 'codex' && FUTURE.test(clause) && /\bwe(?:'ll| will)? reset again\b/i.test(clause)) return 'reset'
  return
}

function stageOf(kind: Kind, clause: string): Stage {
  if (FUTURE_ACTION.test(clause)) return 'announced'
  if (kind === 'credit' && /\bactivated\b.{0,100}\b(?:land|roll out|arrive)\b/i.test(clause)) return 'started'
  if (kind === 'credit' && ISSUED.test(clause)) return 'issued'
  if (kind === 'reset' && QUOTA_RESET_DONE.test(clause.trim())) return 'completed'
  if (COMPLETE.test(clause)) return kind === 'credit' ? 'issued' : 'completed'
  if (FUTURE.test(clause) && !/\b(?:now|currently|right now)\b/i.test(clause)) return 'announced'
  if (STARTED.test(clause)) return 'started'
  return 'reported'
}

function audienceOf(clause: string, tool: ResetTool): Localized {
  const platform = tool === 'gemini'
  // 带排除项、地域或条件时，单独提取套餐/「所有人」会扩大适用范围。
  const qualified = /\b(?:except|excluding|only if|eligible|selected|some|trial|pilot|region|country|countries|users in|users who|subscribers who|accounts in)\b/i.test(clause)
  if (!qualified) {
    const plans = PLAN_RECIPIENTS.exec(clause)
    const names = (plans?.[1] ?? plans?.[2])?.match(new RegExp(PLAN, 'g'))
    if (names?.length) return localized(`${platform ? 'Antigravity ' : ''}${names.join('、')}`, `${platform ? 'Antigravity ' : ''}${names.join(', ')}`)
    if (platform && /\ball (?:Antigravity|AGY) users\b/i.test(clause)) return localized('所有 Antigravity 用户', 'All Antigravity users')
    if (tool === 'codex' && /\bglobal reset\b/i.test(clause)) return localized('全球重置，具体套餐见原公告', 'Global reset. See the announcement for eligible plans.')
    const unspecifiedGroup = /\b(?:everyone|all (?:users|subscribers|customers|accounts)) (?:on|of|with|who|in|under|using|from) (?!antigravity\b|agy\b|codex\b|claude code\b)/i.test(clause)
    if (!unspecifiedGroup && /\b(?:everyone|all (?:users|subscribers|customers|accounts))\b/i.test(clause)) {
      return platform
        ? localized('所有 Antigravity 用户', 'All Antigravity users')
        : localized('公告所指的全部用户', 'All users covered by the announcement')
    }
    if (/\b(?:paid users|paid subscribers|all paying users)\b/i.test(clause)) {
      return platform ? localized('Antigravity 付费用户', 'Paid Antigravity users') : localized('付费用户', 'Paid users')
    }
  }
  return platform
    ? localized('Antigravity 用户，具体范围见原公告', 'Antigravity users. See the announcement for eligibility.')
    : localized('具体适用范围见原公告', 'See the announcement for eligibility.')
}

const SUMMARIES: Record<Kind, Partial<Record<Stage, Localized>>> = {
  reset: {
    announced: localized('团队预告将重置使用额度。', 'The team announced an upcoming quota reset.'),
    started: localized('团队宣布已开始重置使用额度。', 'The team has started resetting usage quotas.'),
    completed: localized('团队确认本轮使用额度重置已完成。', 'The team confirmed that the quota reset was complete.'),
    reported: localized('团队发布了使用额度重置公告，未说明发放进度。', 'The team reported a quota reset without specifying its rollout stage.'),
  },
  credit: {
    announced: localized('团队预告将发放可使用的额度重置卡。', 'The team announced an upcoming grant of reset credits.'),
    started: localized('团队宣布已开始发放额度重置卡。', 'The team has started distributing reset credits.'),
    issued: localized('团队宣布额度重置卡已发放或开放领取。', 'The team announced that reset credits had been issued or made available.'),
    reported: localized('团队发布了额度重置卡公告，未说明发放进度。', 'The team reported reset credits without specifying their rollout stage.'),
  },
}

// 原文摘录只取本条公告句子的前缀。分词上限之外再限制字符，防止无空格的长链接或长词撑满页面。
function excerptOf(clause: string): string {
  const text = clause.trim().replace(/\s+/g, ' ')
  const prefix = text.split(' ').slice(0, 20).join(' ').slice(0, 159).trimEnd()
  return prefix.length < text.length ? `${prefix}…` : prefix
}

function summary(kind: Kind, stage: Stage, clause: string): Localized {
  if (stage === 'announced' && /\btomorrow\b/i.test(clause)) {
    return kind === 'reset'
      ? localized('团队预告将在发帖次日重置使用额度。', 'The team planned to reset usage quotas the day after the announcement.')
      : localized('团队预告将在发帖次日发放额度重置卡。', 'The team planned to issue reset credits the day after the announcement.')
  }
  return SUMMARIES[kind][stage] ?? SUMMARIES[kind].reported!
}

/** 输入应为来源账号自己的帖子；转推、引文不作为作者本人的公告。未知阶段照录，不按发帖时间推算到账。 */
export function resetEventsOf(post: OfficialResetPost): ResetEvent[] {
  const author = RESET_AUTHORS[post.tool]
  const date = new Date(post.announcedAt)
  if (!author || author.toLowerCase() !== post.author.toLowerCase() || !/^\d{1,25}$/.test(post.id) || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(post.announcedAt) || !Number.isFinite(+date)) return []
  const url = URL.parse(post.url)
  if (!url || url.origin !== 'https://x.com' || url.pathname.toLowerCase() !== `/${author.toLowerCase()}/status/${post.id}`) return []
  const text = post.text.trim()
  if (/^(?:RT\s+@|QT\s+@|[“"])/i.test(text) || (post.tool === 'gemini' && !/\b(?:AGY|Antigravity)\b/i.test(text))) return []

  const events = new Map<string, ResetEvent>()
  function record(kind: Kind, stage: Stage, clause: string, scope = clause) {
    const id = `${post.tool}-${post.id}-${kind}-${stage}`
    const expectedBy = kind === 'reset' && stage === 'announced' ? resetDeadline(clause, date) : undefined
    if (!events.has(id)) events.set(id, {
      id, tool: post.tool, kind, stage,
      announcedAt: date.toISOString(),
      ...(expectedBy ? { expectedBy } : {}),
      details: summary(kind, stage, clause),
      audience: audienceOf(scope, post.tool),
      excerpt: excerptOf(clause),
      sourceUrl: `https://x.com/${author}/status/${post.id}`,
      sourceName: SOURCE_NAMES[post.tool],
    })
  }

  // Tibo 对 12 月 2 日预告的后续确认没有提额度。仅收录已核对的原帖，其他无上下文的 reset 仍然跳过。
  if (post.tool === 'codex' && post.id === '2128395632465576043' && text === 'My dot just confirmed that the reset is done') {
    record('reset', 'completed', text)
    return [...events.values()]
  }

  // 按公告句子分类，避免把第二句新模型的套餐归给第一句额度重置。
  const clauses = text.split(/https?:\/\/\S+|(?<=[.!?])\s+|[;\n]+|🚀|(?<=\w),? (?:and|but) (?=(?:tomorrow[, ]+)?we(?:'ll|'re|'ve| will| are| have) )/i)
  for (const [index, original] of clauses.entries()) {
    const clause = original.replace(/[’‘]/g, "'")
    const kind = kindOf(clause, post.tool)
    if (!kind) continue
    const stage = stageOf(kind, clause)
    // 未说阶段也能是公告（如「Codex quota reset for Pro subscribers」）；普通谈论术语不构成事件。
    if (stage === 'reported' && !/^\s*(?:(?:announcement|update):?\s+)?(?:(?:Codex|Claude Code|Gemini)\s+)?(?:(?:quota reset|usage [\w -]*reset|reset credits?|banked reset)(?:\s+(?:for|on)\b|[.:!]?\s*$)|reset everyone's (?:Gemini )?quota|we (?:have )?reset (?:everyone's |all |your |Codex |Gemini )*(?:quota|usage limits))/i.test(clause)) continue
    const previous = clauses[index - 1] ?? ''
    const audience = /^\s*to all (?:the )?[\w ,]+[.!]?\s*$/i.test(previous) ? `${previous} ${clause}` : clause
    record(kind, stage, original, audience)
    // 同一条 Codex 公告先确认上一轮分批到账，再预告下一轮，二者有独立阶段。
    if (kind === 'reset' && post.tool === 'codex' && /\bwe reset again\b/i.test(clause) && /\bpropagat\w*\b.{0,70}\ball done\b/i.test(previous)) record(kind, 'completed', previous)
  }
  return [...events.values()]
}
