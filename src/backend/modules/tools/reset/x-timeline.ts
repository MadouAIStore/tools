import { z } from 'zod'

import { RESET_AUTHORS, type OfficialResetPost, type ResetTool } from './reset-post.ts'

const xId = z.string().regex(/^\d{1,19}$/)
const userResult = z.object({ data: z.object({ id: xId, username: z.string() }) })
const postPage = z.object({
  data: z.array(z.object({
    id: xId,
    author_id: xId,
    text: z.string(),
    note_post: z.object({ text: z.string() }).optional(),
    created_at: z.iso.datetime({ offset: true }),
  })).optional(),
  meta: z.object({ result_count: z.number().int().nonnegative(), next_token: z.string().min(1).optional() }),
})

const DAY_MS = 86_400_000
const accountIds = new Map<string, { id: string; expires: number }>()

async function readX(url: URL, bearer: string, fetcher: typeof fetch) {
  const response = await fetcher(url, {
    headers: { Authorization: `Bearer ${bearer}` },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`X API 返回 HTTP ${response.status}`)
  const body: unknown = await response.json()
  if (typeof body === 'object' && body !== null && 'errors' in body && Array.isArray(body.errors) && body.errors.length) {
    throw new Error('X API 返回了部分错误，下次重读这一批公告')
  }
  return body
}

async function officialUserId(author: string, bearer: string, fetcher: typeof fetch) {
  const cached = accountIds.get(author)
  if (cached && cached.expires > Date.now()) return cached.id
  const url = new URL(`https://api.x.com/2/users/by/username/${author}`)
  const { data } = userResult.parse(await readX(url, bearer, fetcher))
  if (data.username.toLowerCase() !== author.toLowerCase()) throw new Error('X 账号与配置的公告作者不符')
  accountIds.set(author, { id: data.id, expires: Date.now() + DAY_MS })
  return data.id
}

/** 首次看近七天，此后按帖子 ID 补齐停机期间的公告。整批分页读完才交给服务提交游标。 */
export async function readResetTimeline(tool: ResetTool, sinceId: string | null, bearer: string, fetcher = fetch): Promise<OfficialResetPost[]> {
  const author = RESET_AUTHORS[tool]
  const authorId = await officialUserId(author, bearer, fetcher)
  const url = new URL(`https://api.x.com/2/users/${authorId}/tweets`)
  url.searchParams.set('max_results', '100')
  url.searchParams.set('exclude', 'retweets')
  url.searchParams.set('post.fields', 'created_at,note_post')
  url.searchParams.set('expansions', 'author_id')
  if (sinceId) url.searchParams.set('since_id', xId.parse(sinceId))
  else url.searchParams.set('start_time', new Date(Date.now() - 7 * DAY_MS).toISOString())

  const posts: OfficialResetPost[] = []
  const tokens = new Set<string>()
  while (true) {
    const page = postPage.parse(await readX(url, bearer, fetcher))
    const rows = page.data ?? []
    if (rows.length !== page.meta.result_count) throw new Error('X 时间线记录不完整')
    for (const row of rows) {
      if (row.author_id !== authorId) throw new Error('X 时间线含有其他作者的帖子')
      posts.push({
        tool, author, id: row.id, announcedAt: row.created_at,
        text: row.note_post?.text || row.text,
        url: `https://x.com/${author}/status/${row.id}`,
      })
    }

    const next = page.meta.next_token
    if (!next) return posts
    if (tokens.has(next)) throw new Error('X 时间线分页未前进')
    tokens.add(next)
    url.searchParams.set('pagination_token', next)
  }
}
