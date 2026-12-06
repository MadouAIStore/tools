import sanitizeHtml from 'sanitize-html'
import { z } from 'zod'

import { RESET_AUTHORS } from './reset-post.ts'
import type { OfficialResetPost, ResetTool } from './reset-post.ts'

// 三个公开栏目用同一份索引加载完整历史。只取出处链接，摘要、阶段和翻译都交由原帖核验。
const INDEX = 'https://airesetalert.com/api/events'
const INDEX_TOOL = { codex: 'codex', claude: 'claude-code', gemini: 'antigravity' } as const
const indexSchema = z.object({ events: z.array(z.object({ tool: z.string() }).loose()).min(1) })
const links = z.array(z.object({ url: z.string() }))
const eventSchema = z.object({ posts: links, sources: links })
const embedSchema = z.object({ url: z.string(), author_url: z.string(), html: z.string() })
const X_HOSTS = new Set(['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'])
const X_EPOCH = 1288834974657n
const GONE = Symbol('已删除的原帖')

type Index = z.infer<typeof indexSchema>
type Source = { id: string, url: string }
type DiscoveryState = {
  index?: { promise: Promise<Index>, expires: number }
  lastIndex?: { data: Index, etag: string | null, modified: string | null }
  embedRetryAt?: number
  cursor: Partial<Record<ResetTool, number>>
  unavailable: Map<string, number>
}
const states = new WeakMap<typeof fetch, DiscoveryState>()

async function request(url: string, fetcher: typeof fetch, validators?: Record<string, string>) {
  try {
    return await fetcher(url, { signal: AbortSignal.timeout(10_000), redirect: 'error', headers: { accept: 'application/json', ...validators } })
  } catch (error) {
    const reason = error instanceof Error && error.cause instanceof Error ? error.cause.message : String(error)
    throw new Error(`无法读取重置公告数据源 ${new URL(url).hostname}（${reason}）`, { cause: error })
  }
}

async function readJson(response: Response, url: string, limit: number, allowGone = false): Promise<unknown> {
  if (!response.ok || Number(response.headers.get('content-length')) > limit || !response.body) {
    await response.body?.cancel()
    if (allowGone && (response.status === 404 || response.status === 410)) return GONE
    throw new Error(`重置公告数据源响应异常（${new URL(url).hostname}，HTTP ${response.status}）`)
  }
  const chunks: Uint8Array[] = []
  let length = 0
  const reader = response.body.getReader()
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit) {
        await reader.cancel()
        throw new Error('重置公告数据源响应超过大小限制')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function retryAt(header: string | null): number {
  if (header && /^\d+$/.test(header)) return Date.now() + Number(header) * 1_000
  const absolute = Date.parse(header ?? '')
  return Number.isFinite(absolute) ? absolute : Date.now() + 5 * 60_000
}

async function loadIndex(state: DiscoveryState, fetcher: typeof fetch): Promise<Index> {
  // 索引完整下载每个客户端五分钟一次。三个工具共用请求，保留验证器以便重复轮询返回 304。
  if (state.index && Date.now() < state.index.expires) return state.index.promise
  const validators: Record<string, string> = {}
  if (state.lastIndex?.etag) validators['if-none-match'] = state.lastIndex.etag
  if (state.lastIndex?.modified) validators['if-modified-since'] = state.lastIndex.modified
  let retryAfter: number | undefined
  const promise = (async () => {
    const response = await request(INDEX, fetcher, validators)
    if (response.status === 304 && state.lastIndex) return state.lastIndex.data
    if (response.status === 429) retryAfter = retryAt(response.headers.get('retry-after'))
    const data = indexSchema.parse(await readJson(response, INDEX, 2_000_000))
    state.lastIndex = { data, etag: response.headers.get('etag'), modified: response.headers.get('last-modified') }
    return data
  })()
  state.index = { promise, expires: Date.now() + 5 * 60_000 }
  try {
    return await promise
  } catch (error) {
    if (state.index?.promise === promise) {
      if (retryAfter !== undefined) state.index.expires = retryAfter
      else state.index = undefined
    }
    throw error
  }
}

function xPath(raw: string): string | null {
  const url = URL.parse(raw)
  if (!url || url.protocol !== 'https:' || !X_HOSTS.has(url.hostname) || url.port || url.username || url.password) return null
  return url.pathname.replace(/\/$/, '')
}

function sourceOf(raw: string, author: string): Source | null {
  const match = /^\/([a-z0-9_]{1,15})\/status\/([1-9]\d{15,19})$/i.exec(xPath(raw) ?? '')
  if (!match || match[1].toLowerCase() !== author.toLowerCase()) return null
  return { id: match[2], url: `https://x.com/${author}/status/${match[2]}` }
}

function candidates(index: Index, tool: ResetTool): Source[] {
  const rows = index.events.filter(row => row.tool === INDEX_TOOL[tool])
  if (!rows.length) throw new Error(`重置公告索引缺少 ${tool} 栏目`)
  const sources = new Map<string, Source>()
  for (const row of rows) {
    const event = eventSchema.parse(row)
    for (const { url } of [...event.posts, ...event.sources]) {
      const source = sourceOf(url, RESET_AUTHORS[tool])
      if (source) sources.set(source.id, source)
    }
  }
  if (!sources.size) throw new Error(`重置公告索引的 ${tool} 栏目缺少可识别的官方原帖链接`)
  return [...sources.values()].sort((a, b) => b.id.length - a.id.length || b.id.localeCompare(a.id))
}

function readTweet(html: string, source: Source, author: string): string {
  let quote = false
  let paragraph = false
  let permalink = false
  let text = ''
  sanitizeHtml(html.replace(/<br\s*\/?>/gi, '\n'), {
    allowedTags: ['blockquote', 'p', 'a'],
    allowedAttributes: {},
    onOpenTag(tag, attrs) {
      if (tag === 'blockquote') quote = (attrs.class ?? '').split(/\s+/).includes('twitter-tweet')
      if (!quote) return
      if (tag === 'p') paragraph = true
      if (tag === 'a' && !paragraph && sourceOf(attrs.href ?? '', author)?.id === source.id) permalink = true
    },
    onCloseTag(tag) {
      if (tag === 'blockquote') quote = false
      if (tag === 'p') paragraph = false
    },
    exclusiveFilter(frame) {
      if (quote && frame.tag === 'p' && !text) text = frame.text.trim()
      return false
    },
  })
  if (!text || !permalink) throw new Error('X 返回的嵌入内容缺少可核验的正文或原帖链接')
  return text
}

async function verify(tool: ResetTool, source: Source, fetcher: typeof fetch, state: DiscoveryState): Promise<OfficialResetPost | null> {
  if (Date.now() < (state.embedRetryAt ?? 0)) throw new Error('X 公告核验暂时限流（HTTP 429）')
  const query = new URLSearchParams({ url: source.url, omit_script: 'true', dnt: 'true' })
  const url = `https://publish.x.com/oembed?${query}`
  const response = await request(url, fetcher)
  if (response.status === 429) state.embedRetryAt = Math.max(state.embedRetryAt ?? 0, retryAt(response.headers.get('retry-after')))
  const data = await readJson(response, url, 64_000, true)
  if (data === GONE) return null
  const embed = embedSchema.parse(data)
  const author = RESET_AUTHORS[tool]
  if (sourceOf(embed.url, author)?.id !== source.id || xPath(embed.author_url)?.toLowerCase() !== `/${author.toLowerCase()}`) {
    return null
  }
  const text = readTweet(embed.html, source, author)
  const announcedAt = new Date(Number((BigInt(source.id) >> 22n) + X_EPOCH)).toISOString()
  return { tool, id: source.id, url: source.url, author, text, announcedAt }
}

export async function discoverResetPosts(tool: ResetTool, known: Set<string>, fetcher = fetch, onError?: (error: Error) => void): Promise<OfficialResetPost[]> {
  let state = states.get(fetcher)
  if (!state) {
    state = { cursor: {}, unavailable: new Map() }
    states.set(fetcher, state)
  }
  const index = await loadIndex(state, fetcher)
  for (const [id, expires] of state.unavailable) {
    if (Date.now() >= expires) state.unavailable.delete(id)
  }
  const pending = candidates(index, tool).filter(source => !known.has(source.id) && !state.unavailable.has(source.url))
  // 每轮优先发现最近 3 条，再轮转回补至多 3 条。旧帖持续失败也不会挡住更早的记录。
  const recent = pending.slice(0, 3)
  const older = pending.slice(3)
  const cursor = (state.cursor[tool] ?? 0) % (older.length || 1)
  const backfill = [...older.slice(cursor), ...older.slice(0, cursor)].slice(0, 3)
  state.cursor[tool] = cursor + backfill.length
  const batch = [...recent, ...backfill]
  const posts: OfficialResetPost[] = []
  let failure: Error | undefined
  for (let offset = 0; offset < batch.length; offset += 2) {
    const pair = batch.slice(offset, offset + 2)
    const results = await Promise.allSettled(pair.map(source => verify(tool, source, fetcher, state)))
    for (const [i, result] of results.entries()) {
      if (result.status === 'rejected') {
        failure = result.reason instanceof Error ? result.reason : new Error(String(result.reason))
        onError?.(failure)
      } else if (result.value) {
        posts.push(result.value)
      } else {
        // 撤回、永久不可见、作者不符的链接稍后再看，以免旧帖占满回补名额。
        state.unavailable.set(pair[i].url, Date.now() + 24 * 3_600_000)
      }
    }
    if (Date.now() < (state.embedRetryAt ?? 0)) break
  }
  if (failure && !posts.length) throw failure
  return posts
}
