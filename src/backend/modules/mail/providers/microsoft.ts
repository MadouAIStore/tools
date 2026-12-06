import { ImapFlow } from 'imapflow'

import { escapeRegExp, formatDate, INLINE_IMAGE_MAX, INLINE_IMAGES_TOTAL_MAX, readBox } from '../imap-read.ts'
import { MailFetchError, newestFirst, toMessage } from '../mail-message.ts'
import type { MailBox, MailMessage } from '../mail-message.ts'

/**
 * 微软邮箱直接取信（Outlook 取件工具）：用 Client ID + 授权码（OAuth 的 refresh token）向微软换访问令牌，
 * 令牌能读 Graph 的邮件就走 Graph，能登录 IMAP 就走 IMAP（outlook.office365.com，XOAUTH2）。
 * 地址都是固定的，调用方只能给账号，不能指定连到哪
 */
const TOKEN_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/token'
const GRAPH = 'https://graph.microsoft.com/v1.0'
export const OUTLOOK_IMAP = { host: 'outlook.office365.com', port: 993 }

const IMAP_SCOPE = 'https://outlook.office.com/IMAP.AccessAsUser.All offline_access'
const GRAPH_SCOPE = 'https://graph.microsoft.com/.default offline_access'

/** 令牌的 scope 里有 IMAP（outlook.office.com 的）或 Graph 的读邮件权限；Graph 的 scope 在个人账号上常不带前缀 */
const IMAP_GRANT = /outlook\.office(?:365)?\.com\/IMAP\.AccessAsUser\.All/i
const GRAPH_GRANT = /(?:^|\s)(?:https:\/\/graph\.microsoft\.com\/)?Mail\.(?:Read|ReadWrite|ReadBasic)(?:\.\w+)?(?=\s|$)/i

export type PickupMethod = 'graph' | 'imap'

/** 取件失败的种类：前端按它给出说明与怎么办（说明的中文在 OutlookPickupService 里） */
export type PickupFailure =
  | 'token_invalid'
  | 'token_malformed'
  | 'client_invalid'
  | 'client_secret'
  | 'interaction_required'
  | 'account_blocked'
  | 'no_mail_scope'
  | 'imap_denied'
  | 'timeout'
  | 'network'
  | 'microsoft'

export class PickupError extends MailFetchError {
  override name = 'PickupError'
  readonly failure: PickupFailure
  /** 微软给的原文（AADSTS 编号那一行），排查用 */
  readonly detail: string

  constructor(failure: PickupFailure, detail = '') {
    super(detail || failure)
    this.failure = failure
    this.detail = detail
  }
}

/** 换令牌时这个 scope 不行（没授权过、不存在），换下一种试；最后都不行时报 no_mail_scope */
class ScopeRejected extends Error {}

interface TokenErrorBody {
  error?: string
  error_description?: string
  error_codes?: number[]
}

/** 微软的错误说明很长（带 Trace ID、时间），只留第一句 */
function firstLine(text: string | undefined) {
  return (text ?? '').split(/\r?\n/)[0]!.replace(/\s*Trace ID:.*$/i, '').trim().slice(0, 300)
}

/** 换令牌失败的原因（纯函数，测试直接调用） */
export function tokenFailure(body: TokenErrorBody | null, status: number): PickupError | ScopeRejected {
  const error = body?.error ?? ''
  const codes = body?.error_codes ?? []
  const detail = firstLine(body?.error_description) || `HTTP ${status}`
  const has = (...list: number[]) => list.some(code => codes.includes(code))
  if (error === 'invalid_scope' || has(70011, 65001, 65002)) return new ScopeRejected(detail)
  if (has(700016, 70002, 700025, 7000215) || error === 'unauthorized_client') return new PickupError('client_invalid', detail)
  if (has(7000218) || error === 'invalid_client') return new PickupError('client_secret', detail)
  if (has(9002313, 900144)) return new PickupError('token_malformed', detail)
  if (has(50057, 50053, 50034, 53003)) return new PickupError('account_blocked', detail)
  if (has(50076, 50079, 50158, 50072, 50125) || error === 'interaction_required') return new PickupError('interaction_required', detail)
  if (error === 'invalid_grant') return new PickupError('token_invalid', detail)
  if (error === 'invalid_request' && /refresh_token/i.test(detail)) return new PickupError('token_malformed', detail)
  return new PickupError('microsoft', detail)
}

/** 网络错误：超时与连不上分开说 */
function networkFailure(error: unknown, what: string) {
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return new PickupError('timeout', `${what} 没有响应`)
  return new PickupError('network', error instanceof Error ? error.message : String(error))
}

interface Token {
  accessToken: string
  refreshToken: string | null
  scope: string
}

async function requestToken(clientId: string, refreshToken: string, scope?: string): Promise<Token> {
  const body = new URLSearchParams({ client_id: clientId, grant_type: 'refresh_token', refresh_token: refreshToken })
  if (scope) body.set('scope', scope)
  let response: Response
  try {
    response = await fetch(TOKEN_URL, { method: 'POST', body, headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) })
  } catch (error) {
    throw networkFailure(error, 'login.microsoftonline.com')
  }
  const json = (await response.json().catch(() => null)) as (TokenErrorBody & { access_token?: string; refresh_token?: string; scope?: string }) | null
  if (response.ok && json?.access_token) return { accessToken: json.access_token, refreshToken: json.refresh_token ?? null, scope: json.scope ?? '' }
  throw tokenFailure(json, response.status)
}

/** 令牌能用哪种方式读邮件；按指定的 scope 换来、却没在 scope 里写明的，按要的那种算 */
export function methodOf(granted: string, requested?: string): PickupMethod | null {
  if (IMAP_GRANT.test(granted)) return 'imap'
  if (GRAPH_GRANT.test(granted)) return 'graph'
  if (!granted && requested === IMAP_SCOPE) return 'imap'
  return null
}

// ---- Graph ----

const GRAPH_FOLDER: Record<MailBox, string> = { inbox: 'inbox', junk: 'junkemail' }

/** Graph 拒绝访问邮件（令牌没有读邮件的权限）：换 IMAP 试 */
class GraphDenied extends Error {}

async function graphGet<T>(token: string, path: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${GRAPH}${path}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json', prefer: 'outlook.body-content-type="html"' },
      signal: AbortSignal.timeout(20_000),
    })
  } catch (error) {
    throw networkFailure(error, 'graph.microsoft.com')
  }
  const json = (await response.json().catch(() => null)) as (T & { error?: { code?: string; message?: string } }) | null
  if (response.ok && json) return json
  const detail = firstLine(json?.error?.message) || `HTTP ${response.status}`
  if (response.status === 401 || response.status === 403) throw new GraphDenied(detail)
  throw new PickupError('microsoft', `${json?.error?.code ?? 'Graph'}: ${detail}`)
}

interface GraphAddress {
  emailAddress?: { name?: string; address?: string }
}

interface GraphMessage {
  id: string
  subject?: string | null
  from?: GraphAddress | null
  toRecipients?: GraphAddress[]
  receivedDateTime?: string
  body?: { contentType?: string; content?: string }
}

interface GraphAttachment {
  id: string
  isInline?: boolean
  size?: number
  contentType?: string
  contentId?: string
  contentBytes?: string
}

/** HTML 正文里引用的内嵌图片（cid:）换成 data URI；图片大、多的不内联（与 IMAP 一样的上限） */
async function inlineImages(token: string, messageId: string, body: string) {
  const base = `/me/messages/${encodeURIComponent(messageId)}/attachments`
  const { value } = await graphGet<{ value: GraphAttachment[] }>(token, `${base}?$select=id,isInline,size,contentType`)
  let budget = INLINE_IMAGES_TOTAL_MAX
  const wanted = value.filter(item => {
    const size = item.size ?? 0
    if (!item.isInline || !item.contentType?.startsWith('image/') || size > INLINE_IMAGE_MAX || size > budget) return false
    budget -= size
    return true
  })
  for (const item of wanted.slice(0, 8)) {
    const file = await graphGet<GraphAttachment>(token, `${base}/${encodeURIComponent(item.id)}`)
    const cid = file.contentId?.trim().replace(/^</, '').replace(/>$/, '')
    if (cid && file.contentBytes) body = body.replace(new RegExp(`cid:${escapeRegExp(cid)}`, 'gi'), `data:${file.contentType ?? item.contentType};base64,${file.contentBytes}`)
  }
  return body
}

async function readGraphBox(token: string, box: MailBox, top: number): Promise<MailMessage[]> {
  const query = `$top=${top}&$orderby=receivedDateTime%20desc&$select=id,subject,from,toRecipients,receivedDateTime,body`
  const { value } = await graphGet<{ value: GraphMessage[] }>(token, `/me/mailFolders/${GRAPH_FOLDER[box]}/messages?${query}`)
  return Promise.all(
    value.map(async mail => {
      const html = mail.body?.contentType?.toLowerCase() === 'html'
      let body = mail.body?.content ?? ''
      // 内嵌图片取不到不影响正文
      if (html && /cid:/i.test(body)) body = await inlineImages(token, mail.id, body).catch(() => body)
      return toMessage({
        box,
        key: `outlook-graph\n${mail.id}`,
        date: formatDate(mail.receivedDateTime),
        from: { name: mail.from?.emailAddress?.name ?? '', address: mail.from?.emailAddress?.address ?? '' },
        to: mail.toRecipients?.[0]?.emailAddress?.address ?? '',
        subject: mail.subject ?? '',
        html,
        body,
      })
    }),
  )
}

// ---- IMAP ----

/** imapflow 的错误：登录被拒（授权码与邮箱不是同一个账号、IMAP 被关）与账号被锁分开说 */
function imapFailure(error: unknown) {
  if (error instanceof PickupError) return error
  const err = (error ?? {}) as { authenticationFailed?: boolean; code?: string; message?: string; responseText?: string }
  const detail = err.responseText || err.message || String(error)
  // 账号要验证、被临时锁定时，微软的 IMAP 登录成功后回这一句
  if (/authenticated but not connected|account is locked|blocked/i.test(detail)) return new PickupError('account_blocked', detail)
  if (err.authenticationFailed) return new PickupError('imap_denied', detail)
  if (err.code === 'CONNECT_TIMEOUT' || err.code === 'GREETING_TIMEOUT' || err.code === 'ETIMEOUT') return new PickupError('timeout', 'outlook.office365.com 没有响应')
  return new PickupError('network', detail)
}

async function readImap(email: string, accessToken: string, boxes: MailBox[], top: number) {
  const client = new ImapFlow({
    ...OUTLOOK_IMAP,
    secure: true,
    auth: { user: email, accessToken },
    logger: false,
    disableAutoIdle: true,
    connectionTimeout: 20_000,
    greetingTimeout: 16_000,
    socketTimeout: 60_000,
  })
  client.on('error', () => {})
  try {
    await client.connect()
    const messages: MailMessage[] = []
    for (const box of boxes) {
      let path: string | undefined = 'INBOX'
      if (box === 'junk') {
        const list = await client.list()
        path = (list.find(item => item.specialUse === '\\Junk') ?? list.find(item => /^junk/i.test(item.path)))?.path
      }
      if (path) messages.push(...(await readBox(client, path, box, top, 'outlook-imap')))
    }
    return messages
  } catch (error) {
    throw imapFailure(error)
  } finally {
    await client.logout().catch(() => client.close())
  }
}

export interface PickupInput {
  email: string
  clientId: string
  refreshToken: string
  boxes: MailBox[]
  top: number
}

/**
 * 取一个微软邮箱最近的邮件。先不指定 scope 换令牌（得到授权时的那一种），看它能用 Graph 还是 IMAP；
 * 都不能时依次指定 IMAP、Graph 的 scope 再换。微软换令牌时常顺带换一个新的授权码，返回给前端接着用
 */
export async function pickupOutlook(input: PickupInput) {
  let refreshToken = input.refreshToken
  let rejected = ''
  for (const scope of [undefined, IMAP_SCOPE, GRAPH_SCOPE]) {
    let token: Token
    try {
      token = await requestToken(input.clientId, refreshToken, scope)
    } catch (error) {
      if (error instanceof ScopeRejected) {
        rejected = error.message
        continue
      }
      throw error
    }
    if (token.refreshToken) refreshToken = token.refreshToken
    const method = methodOf(token.scope, scope)
    if (!method) {
      rejected = token.scope ? `scope: ${token.scope}` : rejected
      continue
    }
    try {
      const messages =
        method === 'graph'
          ? (await Promise.all(input.boxes.map(box => readGraphBox(token.accessToken, box, input.top)))).flat()
          : await readImap(input.email, token.accessToken, input.boxes, input.top)
      return { method, refreshToken, messages: newestFirst(messages) }
    } catch (error) {
      if (error instanceof GraphDenied) {
        rejected = error.message
        continue
      }
      throw error
    }
  }
  throw new PickupError('no_mail_scope', rejected)
}
