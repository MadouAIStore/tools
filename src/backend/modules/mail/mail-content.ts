/**
 * 邮件内容的整理：纯文本（列表的摘要）、验证码与登录 / 验证链接（买家收信主要就是为了这两样，单独拿出来放在最前面）
 */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decode(text: string) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1))
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole
    }
    return ENTITIES[name.toLowerCase()] ?? whole
  })
}

/** 营销邮件预览文字后面塞满的零宽字符、软连字符与组合用字符 */
const INVISIBLE = /[­͏᠎​-‏⁠-⁤﻿]/g

export function isHtml(body: string) {
  return /<(html|body|div|table|p|br|span|a)\b/i.test(body)
}

/** 邮件正文的纯文本：去掉样式、脚本与标签，块之间换行 */
export function mailText(body: string): string {
  const text = isHtml(body)
    ? decode(
        body
          .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, ' ')
          .replace(/<!--[\s\S]*?-->/g, ' ')
          .replace(/<(br|hr)\b[^>]*>/gi, '\n')
          .replace(/<\/(p|div|tr|li|h\d|table|blockquote)>/gi, '\n')
          .replace(/<[^>]+>/g, ' '),
      )
    : body
  return text
    .replace(INVISIBLE, '')
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ *\r?\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const CODE_WORDS = /验证码|校验码|动态码|确认码|安全码|一次性|code|otp|passcode|verification|verify|pin\b/gi
const CODE = /(?<![\w./:-])(\d{4,8}|\d{3}[- ]\d{3})(?![\w./:-])/g
const YEAR = /^(19|20)\d{2}$/

/** 验证码：标题或正文中“验证码 / code”前后的 4–8 位数字（含 123-456 这种），最多 3 个 */
export function findCodes(subject: string, text: string): string[] {
  const codes = new Set<string>()
  const scan = (source: string) => {
    for (const word of source.matchAll(CODE_WORDS)) {
      const start = word.index ?? 0
      // 关键词之后 80 个字、之前 30 个字（“123456 is your code”）
      const window = source.slice(Math.max(0, start - 30), start + word[0].length + 80)
      for (const match of window.matchAll(CODE)) {
        const code = match[1]!.replace(/[- ]/, '')
        if (!YEAR.test(code)) codes.add(code)
      }
    }
  }
  scan(subject)
  scan(text)
  // 标题里单独的一串数字通常就是验证码（“123456 是你的 Microsoft 验证码”已在上面找到，这里兜底没写关键词的）
  if (!codes.size) {
    for (const match of subject.matchAll(CODE)) {
      const code = match[1]!.replace(/[- ]/, '')
      if (code.length >= 5 && !YEAR.test(code)) codes.add(code)
    }
  }
  return [...codes].slice(0, 3)
}

export interface MailLink {
  label: string
  url: string
}

const LINK_WORDS = /sign\s?in|log\s?in|verify|verification|confirm|activate|reset|magic|登录|登入|验证|确认|激活|重置/i
const SKIP_WORDS = /unsubscribe|opt.?out|cancel|privacy|support|help|退订|取消|隐私/i

function stripTags(html: string) {
  return mailText(decode(html.replace(/<[^>]+>/g, ' ')))
}

/** 登录、验证、确认类的链接（最多 3 个）：HTML 按链接文字与地址判断，纯文本按链接前面那段话判断 */
export function findLinks(body: string): MailLink[] {
  const links = new Map<string, MailLink>()
  if (isHtml(body)) {
    for (const match of body.matchAll(/<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
      const url = decode(match[2]!).trim()
      const label = stripTags(match[3]!).slice(0, 40)
      if (!/^https?:\/\//i.test(url) || links.has(url)) continue
      if ((LINK_WORDS.test(label) || /magic-link|verify|confirm|activate/i.test(url)) && !SKIP_WORDS.test(label)) links.set(url, { label, url })
    }
  } else {
    let previous = 0
    for (const match of body.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
      const start = match.index ?? 0
      // 这个链接前面、上一个链接之后的那段话
      const context = body.slice(Math.max(previous, start - 200), start)
      previous = start + match[0].length
      if (LINK_WORDS.test(context) && !SKIP_WORDS.test(context) && !links.has(match[0])) links.set(match[0], { label: '', url: match[0] })
    }
  }
  return [...links.values()].slice(0, 3)
}

/** “名字 <地址>” 拆开；只有地址时名字为空 */
export function parseAddress(value: string): { name: string; address: string } {
  const match = value.match(/^\s*"?(.*?)"?\s*<([^>]+)>\s*$/)
  if (!match) return { name: '', address: value.trim() }
  const address = match[2]!.trim()
  const name = match[1]!.trim()
  return { name: name === address ? '' : name, address }
}
