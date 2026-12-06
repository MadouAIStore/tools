import dns from 'node:dns'
import https from 'node:https'
import net from 'node:net'

import type { MailMessage } from './mail-message.ts'

/**
 * 邮件正文里的站外图片由本站取来、换成 data URI：不少发件方的图片带 Cross-Origin-Resource-Policy: same-origin
 * （如 claude.ai 的标志），浏览器在别的网站上一律不显示——网页版 Outlook 也是经自己的服务器转一手。
 * 地址来自邮件，谁都能往自己的邮箱里发一封带任意地址的邮件，所以只取 https、只连公网地址（按解析出的 IP 判断，
 * 连接时用的就是判断过的那个）、不跟随跳转、只要图片，并且限制张数、大小与总时长；取不到的保持原样
 */

/** 每次取件最多取几张（去重后，按邮件从新到旧）、单张与合计的上限、整体最多等多久 */
const MAX_IMAGES = 30
const IMAGE_MAX = 512 * 1024
const TOTAL_MAX = 4 * 1024 * 1024
const DEADLINE = 6_000

/** SVG 不收：data URI 的 SVG 在 img 里虽然不执行脚本，没必要多一种可能 */
const IMAGE_TYPE = /^image\/(png|jpeg|jpg|gif|webp|bmp|avif|x-icon|vnd\.microsoft\.icon)$/

const BLOCKED = new net.BlockList()
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const)
  BLOCKED.addSubnet(address, prefix, 'ipv4')
for (const [address, prefix] of [
  ['::', 127],
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  BLOCKED.addSubnet(address, prefix, 'ipv6')

/** 不能连的地址：内网、本机、保留段（纯函数，测试直接调用） */
export function isBlockedAddress(address: string) {
  const family = net.isIP(address)
  if (!family) return true
  // IPv4 映射的 IPv6（::ffff:1.2.3.4）按里面的 IPv4 判断；十六进制写法的一律不连。
  // 不能给 BlockList 加 ::ffff:0:0/96：它会把所有 IPv4 地址都映射进去比对，结果全被拦
  if (family === 6 && /^::ffff:/i.test(address)) {
    const v4 = address.slice(7)
    return net.isIP(v4) !== 4 || BLOCKED.check(v4, 'ipv4')
  }
  return BLOCKED.check(address, family === 6 ? 'ipv6' : 'ipv4')
}

type LookupCallback = (error: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void

/** 连接时的 DNS 解析：解析出的地址有一个不能连就整个拒绝（连的就是检查过的地址，不会被二次解析绕过） */
function safeLookup(hostname: string, options: dns.LookupOptions, callback: LookupCallback) {
  dns.lookup(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error, '')
    if (!addresses.length || addresses.some(item => isBlockedAddress(item.address))) {
      return callback(Object.assign(new Error(`${hostname} 解析到了不能访问的地址`), { code: 'EBLOCKED' }), '')
    }
    if (options.all) return callback(null, addresses)
    callback(null, addresses[0]!.address, addresses[0]!.family)
  })
}

/** 正文里能换的图片地址：https、主机名不是 IP（IP 不经解析，直接拒绝最省事） */
export function imageUrls(body: string): string[] {
  const urls: string[] = []
  for (const match of body.matchAll(/<img\b[^>]*?\bsrc\s*=\s*(["'])(https:\/\/[^"']+)\1/gi)) {
    const raw = match[2]!
    try {
      const url = new URL(raw.replace(/&amp;/g, '&'))
      if (url.protocol === 'https:' && !net.isIP(url.hostname.replace(/^\[|\]$/g, '')) && !url.username && !url.password) urls.push(raw)
    } catch {
      // 不是合法的地址，留着
    }
  }
  return urls
}

function download(raw: string, limit: number): Promise<{ type: string; data: Buffer } | null> {
  return new Promise(resolve => {
    let done = false
    const finish = (value: { type: string; data: Buffer } | null) => {
      if (done) return
      done = true
      resolve(value)
    }
    let request: ReturnType<typeof https.get>
    try {
      request = https.get(
        new URL(raw.replace(/&amp;/g, '&')),
        { lookup: safeLookup, timeout: 5_000, headers: { accept: 'image/*', 'user-agent': 'Mozilla/5.0 (compatible; MailImageFetcher)' } },
        response => {
          const type = String(response.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase()
          const declared = Number(response.headers['content-length'] ?? 0)
          // 跳转不跟：跳去哪里没检查过
          if (response.statusCode !== 200 || !IMAGE_TYPE.test(type) || declared > limit) {
            response.resume()
            return finish(null)
          }
          const chunks: Buffer[] = []
          let size = 0
          response.on('data', (chunk: Buffer) => {
            size += chunk.length
            if (size > limit) {
              request.destroy()
              finish(null)
            } else chunks.push(chunk)
          })
          response.on('end', () => finish({ type: type === 'image/jpg' ? 'image/jpeg' : type, data: Buffer.concat(chunks) }))
          response.on('error', () => finish(null))
        },
      )
    } catch {
      return finish(null)
    }
    request.on('timeout', () => request.destroy())
    request.on('error', () => finish(null))
  })
}

/** 把这几封邮件正文里的站外图片换成 data URI（原地修改；整体超时、超量时剩下的保持原样） */
export async function inlineRemoteImages(messages: MailMessage[]) {
  const wanted: string[] = []
  for (const message of messages) {
    if (!message.html) continue
    for (const url of imageUrls(message.body)) if (!wanted.includes(url) && wanted.length < MAX_IMAGES) wanted.push(url)
  }
  if (!wanted.length) return messages

  const images = new Map<string, string>()
  let budget = TOTAL_MAX
  const deadline = new Promise<void>(resolve => setTimeout(resolve, DEADLINE).unref?.())
  await Promise.race([
    Promise.all(
      wanted.map(async url => {
        const image = await download(url, IMAGE_MAX)
        if (!image || image.data.length > budget) return
        budget -= image.data.length
        images.set(url, `data:${image.type};base64,${image.data.toString('base64')}`)
      }),
    ),
    deadline,
  ])
  if (!images.size) return messages
  for (const message of messages) {
    if (!message.html) continue
    message.body = message.body.replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])(https:\/\/[^"']+)\2/gi, (whole, head: string, quote: string, url: string) => {
      const data = images.get(url)
      return data ? `${head}${quote}${data}${quote}` : whole
    })
  }
  return messages
}
