import type { FetchMessageObject, ImapFlow, MessageStructureObject } from 'imapflow'

import { toMessage } from './mail-message.ts'
import type { MailBox, MailMessage } from './mail-message.ts'

/**
 * 经 IMAP 读一个文件夹里最近的邮件：Gmail（应用专用密码）与微软邮箱（OAuth 的 XOAUTH2）共用
 */

/** 正文超过这个大小不下载（营销邮件也就几百 KB） */
const BODY_MAX = 2 * 1024 * 1024
/** 内嵌图片（cid:）单张与每封的上限，超过就不内联 */
export const INLINE_IMAGE_MAX = 512 * 1024
export const INLINE_IMAGES_TOTAL_MAX = 2 * 1024 * 1024

interface BodyPart {
  part: string
  type: string
  charset: string
  size: number
  /** bodyStructure 里的传输编码（quoted-printable、base64……） */
  encoding: string
}

interface InlineImage extends BodyPart {
  cid: string
}

/** bodyStructure 的 size 是传输编码后的大小：base64 每 78 字节对应原文 57 字节 */
function decodedSize(node: MessageStructureObject) {
  const size = node.size ?? 0
  return node.encoding?.toLowerCase() === 'base64' ? Math.floor((size * 57) / 78) : size
}

/** 遍历 MIME 结构：正文（text / html）与内嵌图片；附件、转发的邮件（message/rfc822）不要 */
export function bodyParts(root: MessageStructureObject) {
  const text: BodyPart[] = []
  const html: BodyPart[] = []
  const images: InlineImage[] = []
  const visit = (node: MessageStructureObject) => {
    const type = node.type.toLowerCase()
    if (type === 'message/rfc822') return
    if (node.childNodes?.length) return node.childNodes.forEach(visit)
    // 单段邮件的根节点没有 part 编号，对应 BODY[1]
    const part = node.part ?? '1'
    const disposition = node.disposition?.toLowerCase()
    const filename = node.dispositionParameters?.filename ?? node.parameters?.name
    const item = { part, type, charset: node.parameters?.charset ?? 'utf-8', size: decodedSize(node), encoding: node.encoding?.toLowerCase() ?? '' }
    if ((type === 'text/plain' || type === 'text/html') && disposition !== 'attachment' && !(filename && disposition !== 'inline')) {
      if (item.size <= BODY_MAX) (type === 'text/html' ? html : text).push(item)
      return
    }
    if (node.id && type.startsWith('image/') && disposition !== 'attachment') {
      images.push({ ...item, cid: node.id.trim().replace(/^</, '').replace(/>$/, '') })
    }
  }
  visit(root)
  return { text, html, images }
}

/** downloadMany 只解了传输编码，字符集要自己转（GBK、Big5 等） */
/** quoted-printable：去掉软换行（行尾的 =），=XX 换成那个字节 */
export function decodeQuotedPrintable(content: Buffer) {
  const text = content.toString('latin1').replace(/=\r?\n/g, '')
  return Buffer.from(text.replace(/=([\da-f]{2})/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16))), 'latin1')
}

/**
 * downloadMany 按 BODY[<part>.MIME] 里的头解传输编码；单段的邮件（整封就是一段 text/html）这个头是空的
 * （Outlook 的 IMAP 就这样），内容原样回来、=3D 和软换行都还在。这时按 bodyStructure 里的编码自己解
 */
export function transferDecoded(entry: { content?: Buffer | null; meta?: { encoding?: string } } | undefined, encoding: string) {
  const content = entry?.content
  if (!content || entry?.meta?.encoding) return content
  if (encoding === 'quoted-printable') return decodeQuotedPrintable(content)
  if (encoding === 'base64') return Buffer.from(content.toString('latin1').replace(/\s+/g, ''), 'base64')
  return content
}

function decodeText(content: Buffer | null | undefined, charset: string) {
  if (!content) return ''
  try {
    return new TextDecoder(charset).decode(content)
  } catch {
    return new TextDecoder('utf-8').decode(content)
  }
}

export function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const DATE = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

/** 与微软的收信接口一样写成北京时间的“YYYY-MM-DD HH:mm:ss” */
export function formatDate(value: Date | string | undefined) {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? DATE.format(date) : ''
}

/** 一封邮件的正文：有 HTML 用 HTML（内嵌图片换成 data URI），否则用纯文本 */
async function readBody(client: ImapFlow, message: FetchMessageObject) {
  const structure = message.bodyStructure ? bodyParts(message.bodyStructure) : null
  if (!structure) return { html: false, body: '' }
  const useHtml = structure.html.length > 0
  let budget = INLINE_IMAGES_TOTAL_MAX
  const images = useHtml
    ? structure.images.filter(image => {
        if (image.size > INLINE_IMAGE_MAX || image.size > budget) return false
        budget -= image.size
        return true
      })
    : []
  const parts = useHtml ? structure.html : structure.text
  if (!parts.length) return { html: false, body: '' }
  const data = await client.downloadMany(String(message.uid), [...parts, ...images].map(part => part.part), { uid: true })
  let body = parts.map(part => decodeText(transferDecoded(data[part.part], part.encoding), part.charset)).join('\n')
  for (const image of images) {
    const content = transferDecoded(data[image.part], image.encoding)
    if (content) body = body.replace(new RegExp(`cid:${escapeRegExp(image.cid)}`, 'gi'), `data:${image.type};base64,${content.toString('base64')}`)
  }
  return { html: useHtml, body }
}

/** 一个文件夹里最近的 num 封（序号越大越新，直接按序号区间取）；source 区分取信方式，参与生成邮件的 id */
export async function readBox(client: ImapFlow, path: string, box: MailBox, num: number, source: string): Promise<MailMessage[]> {
  const lock = await client.getMailboxLock(path, { readOnly: true })
  try {
    const mailbox = client.mailbox
    const exists = mailbox ? mailbox.exists : 0
    if (!exists) return []
    const uidValidity = mailbox ? String(mailbox.uidValidity) : ''
    const heads = await client.fetchAll(`${Math.max(1, exists - num + 1)}:${exists}`, { uid: true, envelope: true, bodyStructure: true, internalDate: true })
    const messages: MailMessage[] = []
    // 一封一封下载正文：同一个连接上的命令本来也是排队执行的
    for (const head of heads) {
      const { html, body } = await readBody(client, head)
      const from = head.envelope?.from?.[0]
      messages.push(
        toMessage({
          box,
          key: `${source}\n${uidValidity}\n${head.uid}`,
          date: formatDate(head.internalDate ?? head.envelope?.date),
          from: { name: from?.name ?? '', address: from?.address ?? '' },
          to: head.envelope?.to?.[0]?.address ?? '',
          subject: head.envelope?.subject ?? '',
          html,
          body,
        }),
      )
    }
    return messages
  } finally {
    lock.release()
  }
}
