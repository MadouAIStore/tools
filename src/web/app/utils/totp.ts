/**
 * 2FA 动态验证码（TOTP，RFC 6238；HMAC-SHA1 / SHA-256 / SHA-512，位数与周期可变）：在浏览器里算，密钥不发到服务器。
 * 不用 crypto.subtle：http 部署下浏览器不提供它，这里自带三种哈希（SHA-512 用 BigInt）。
 * 只用可擦除的 TS 语法，核对测试向量时可以直接用 node 运行
 */

export type OtpAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** Base32 密钥（忽略空格、短横线、大小写与末尾的 =）；不合法时返回 null */
export function base32Decode(input: string): Uint8Array | null {
  const text = input.replace(/[\s\-_]/g, '').replace(/=+$/, '').toUpperCase()
  if (!text || !/^[A-Z2-7]+$/.test(text)) return null
  const bytes: number[] = []
  let buffer = 0
  let bits = 0
  for (const char of text) {
    buffer = ((buffer << 5) | ALPHABET.indexOf(char)) & 0xfff
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
    }
  }
  return new Uint8Array(bytes)
}

// ── 哈希 ──────────────────────────────────────────────────────────

/** 按 64 字节分块补位（SHA-1、SHA-256 共用），返回大端的 32 位字 */
function paddedWords(data: Uint8Array): Uint32Array {
  const length = data.length
  const words = new Uint32Array((((length + 8) >> 6) + 1) * 16)
  for (let i = 0; i < length; i++) words[i >> 2]! |= data[i]! << (24 - (i % 4) * 8)
  words[length >> 2]! |= 0x80 << (24 - (length % 4) * 8)
  words[words.length - 1] = length * 8
  return words
}

function wordsToBytes(words: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(words.length * 4)
  for (let i = 0; i < words.length; i++) {
    const value = words[i]!
    out[i * 4] = value >>> 24
    out[i * 4 + 1] = (value >>> 16) & 0xff
    out[i * 4 + 2] = (value >>> 8) & 0xff
    out[i * 4 + 3] = value & 0xff
  }
  return out
}

function rotl(value: number, shift: number) {
  return ((value << shift) | (value >>> (32 - shift))) >>> 0
}

function rotr(value: number, shift: number) {
  return (value >>> shift) | (value << (32 - shift))
}

function sha1(data: Uint8Array): Uint8Array {
  const words = paddedWords(data)
  let [a, b, c, d, e] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  const w = new Uint32Array(80)
  for (let block = 0; block < words.length; block += 16) {
    for (let i = 0; i < 80; i++) {
      w[i] = i < 16 ? words[block + i]! : rotl(w[i - 3]! ^ w[i - 8]! ^ w[i - 14]! ^ w[i - 16]!, 1)
    }
    let [aa, bb, cc, dd, ee] = [a, b, c, d, e]
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [(bb & cc) | (~bb & dd), 0x5a827999] : i < 40 ? [bb ^ cc ^ dd, 0x6ed9eba1] : i < 60 ? [(bb & cc) | (bb & dd) | (cc & dd), 0x8f1bbcdc] : [bb ^ cc ^ dd, 0xca62c1d6]
      const temp = (rotl(aa, 5) + f + ee + k + w[i]!) >>> 0
      ;[ee, dd, cc, bb, aa] = [dd, cc, rotl(bb, 30), aa, temp]
    }
    ;[a, b, c, d, e] = [(a + aa) >>> 0, (b + bb) >>> 0, (c + cc) >>> 0, (d + dd) >>> 0, (e + ee) >>> 0]
  }
  return wordsToBytes([a, b, c, d, e])
}

/**
 * SHA-2 的常量是前若干个质数的平方根、立方根的小数部分：用整数开方算出来（第一次用到时算一次），
 * 不抄 80 个 64 位常量的表——抄错一位不容易发现，算出来的由测试向量保证
 */
function integerRoot(value: bigint, k: bigint): bigint {
  let x = 1n << BigInt(Math.ceil(value.toString(2).length / Number(k)))
  for (;;) {
    const y = ((k - 1n) * x + value / x ** (k - 1n)) / k
    if (y >= x) return x
    x = y
  }
}

function firstPrimes(count: number): bigint[] {
  const primes: number[] = []
  for (let n = 2; primes.length < count; n++) {
    if (primes.every(p => n % p)) primes.push(n)
  }
  return primes.map(BigInt)
}

const MASK64 = (1n << 64n) - 1n
let sha256Constants: { h: Uint32Array; k: Uint32Array } | undefined
let sha512Constants: { h: bigint[]; k: bigint[] } | undefined

function constants256() {
  if (!sha256Constants) {
    const primes = firstPrimes(64)
    const low32 = (value: bigint) => Number(value & 0xffffffffn)
    sha256Constants = {
      h: Uint32Array.from(primes.slice(0, 8), p => low32(integerRoot(p << 64n, 2n))),
      k: Uint32Array.from(primes, p => low32(integerRoot(p << 96n, 3n))),
    }
  }
  return sha256Constants
}

function constants512() {
  if (!sha512Constants) {
    const primes = firstPrimes(80)
    sha512Constants = {
      h: primes.slice(0, 8).map(p => integerRoot(p << 128n, 2n) & MASK64),
      k: primes.map(p => integerRoot(p << 192n, 3n) & MASK64),
    }
  }
  return sha512Constants
}

function sha256(data: Uint8Array): Uint8Array {
  const { h: initial, k } = constants256()
  const words = paddedWords(data)
  const h = Uint32Array.from(initial)
  const w = new Uint32Array(64)
  for (let block = 0; block < words.length; block += 16) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) {
        w[i] = words[block + i]!
        continue
      }
      const x = w[i - 15]!
      const y = w[i - 2]!
      w[i] = (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10)) + w[i - 7]! + (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) + w[i - 16]!
    }
    let [a, b, c, d, e, f, g, hh] = h as unknown as [number, number, number, number, number, number, number, number]
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + k[i]! + w[i]!) >>> 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      ;[hh, g, f, e, d, c, b, a] = [g, f, e, (d + t1) >>> 0, c, b, a, (t1 + t2) >>> 0]
    }
    ;[a, b, c, d, e, f, g, hh].forEach((value, i) => (h[i] = h[i]! + value))
  }
  return wordsToBytes(h)
}

function rotr64(value: bigint, shift: bigint) {
  return ((value >> shift) | (value << (64n - shift))) & MASK64
}

function sha512(data: Uint8Array): Uint8Array {
  const { h: initial, k } = constants512()
  const length = data.length
  const bytes = new Uint8Array((((length + 16) >> 7) + 1) * 128)
  bytes.set(data)
  bytes[length] = 0x80
  for (let i = bytes.length - 1, bits = length * 8; bits > 0; i--, bits = Math.floor(bits / 256)) bytes[i] = bits & 0xff
  const h = [...initial]
  const w: bigint[] = Array.from({ length: 80 }, () => 0n)
  for (let offset = 0; offset < bytes.length; offset += 128) {
    for (let i = 0; i < 80; i++) {
      if (i < 16) {
        let value = 0n
        for (let j = 0; j < 8; j++) value = (value << 8n) | BigInt(bytes[offset + i * 8 + j]!)
        w[i] = value
        continue
      }
      const x = w[i - 15]!
      const y = w[i - 2]!
      w[i] = ((rotr64(y, 19n) ^ rotr64(y, 61n) ^ (y >> 6n)) + w[i - 7]! + (rotr64(x, 1n) ^ rotr64(x, 8n) ^ (x >> 7n)) + w[i - 16]!) & MASK64
    }
    let [a, b, c, d, e, f, g, hh] = h as [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint]
    for (let i = 0; i < 80; i++) {
      const t1 = (hh + (rotr64(e, 14n) ^ rotr64(e, 18n) ^ rotr64(e, 41n)) + ((e & f) ^ (~e & g)) + k[i]! + w[i]!) & MASK64
      const t2 = ((rotr64(a, 28n) ^ rotr64(a, 34n) ^ rotr64(a, 39n)) + ((a & b) ^ (a & c) ^ (b & c))) & MASK64
      ;[hh, g, f, e, d, c, b, a] = [g, f, e, (d + t1) & MASK64, c, b, a, (t1 + t2) & MASK64]
    }
    ;[a, b, c, d, e, f, g, hh].forEach((value, i) => (h[i] = (h[i]! + value) & MASK64))
  }
  const out = new Uint8Array(64)
  h.forEach((value, i) => {
    for (let j = 7; j >= 0; j--) {
      out[i * 8 + j] = Number(value & 0xffn)
      value >>= 8n
    }
  })
  return out
}

const HASHES: Record<OtpAlgorithm, { hash: (data: Uint8Array) => Uint8Array; block: number }> = {
  'SHA-1': { hash: sha1, block: 64 },
  'SHA-256': { hash: sha256, block: 64 },
  'SHA-512': { hash: sha512, block: 128 },
}

/** 哈希值（核对测试向量用） */
export function digest(algorithm: OtpAlgorithm, data: Uint8Array): Uint8Array {
  return HASHES[algorithm].hash(data)
}

export function hmac(algorithm: OtpAlgorithm, key: Uint8Array, message: Uint8Array): Uint8Array {
  const { hash, block: size } = HASHES[algorithm]
  const block = new Uint8Array(size)
  block.set(key.length > size ? hash(key) : key)
  const inner = new Uint8Array(size + message.length)
  for (let i = 0; i < size; i++) inner[i] = block[i]! ^ 0x36
  inner.set(message, size)
  const digestOfInner = hash(inner)
  const outer = new Uint8Array(size + digestOfInner.length)
  for (let i = 0; i < size; i++) outer[i] = block[i]! ^ 0x5c
  outer.set(digestOfInner, size)
  return hash(outer)
}

// ── 验证码 ────────────────────────────────────────────────────────

/** 某个计数的验证码（RFC 4226 的动态截取） */
export function hotp(secret: Uint8Array, counter: number, digits = 6, algorithm: OtpAlgorithm = 'SHA-1'): string {
  const message = new Uint8Array(8)
  for (let i = 7, rest = counter; i >= 0; i--, rest = Math.floor(rest / 256)) message[i] = rest & 0xff
  const hash = hmac(algorithm, secret, message)
  const offset = hash[hash.length - 1]! & 0x0f
  const code = (((hash[offset]! & 0x7f) << 24) | (hash[offset + 1]! << 16) | (hash[offset + 2]! << 8) | hash[offset + 3]!) % 10 ** digits
  return String(code).padStart(digits, '0')
}

/** 某个时刻的验证码 */
export function totp(secret: Uint8Array, time = Date.now(), step = 30, digits = 6, algorithm: OtpAlgorithm = 'SHA-1'): string {
  return hotp(secret, Math.floor(time / 1000 / step), digits, algorithm)
}

// ── 认出粘贴进来的内容 ────────────────────────────────────────────

export interface OtpConfig {
  /** 整理后的 Base32 密钥（大写、没有分隔符） */
  secret: string
  key: Uint8Array
  digits: number
  period: number
  algorithm: OtpAlgorithm
  /** otpauth:// 链接里的服务名称与账号，没有时为空 */
  issuer: string
  account: string
  /** 来自 otpauth:// 链接 */
  fromLink: boolean
  /** 密钥不到 16 个字符：照样生成，但值得提醒一句（多半没复制全） */
  short: boolean
}

export type OtpProblem =
  | 'tooLong'
  | 'linkBad'
  | 'hotp'
  | 'linkUnsupported'
  | 'linkNoSecret'
  | 'digits'
  | 'period'
  | 'algorithm'
  | 'looksLink'
  | 'badChar'
  | 'incomplete'

export type OtpParse = ({ ok: true } & OtpConfig) | { ok: false; problem: OtpProblem; params: Record<string, string | number> }

const ALGORITHMS: Record<string, OtpAlgorithm> = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' }

function fail(problem: OtpProblem, params: Record<string, string | number> = {}): OtpParse {
  return { ok: false, problem, params }
}

function decoded(text: string) {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/**
 * 认出一段输入：Base32 密钥（大小写、空格、短横线分组、末尾的 = 都可以）或 otpauth://totp/ 链接（带位数、周期、算法）。
 * 说明文字不在这里：返回问题的种类与参数，页面按语言显示。不要对空白的输入调用
 */
export function parseOtpInput(raw: string): OtpParse {
  const input = raw.trim()
  if (input.length > 512) return fail('tooLong')

  let secretPart = input
  let digits = 6
  let period = 30
  let algorithm: OtpAlgorithm = 'SHA-1'
  let issuer = ''
  let account = ''
  let fromLink = false

  if (/^otpauth:/i.test(input)) {
    // 不用 new URL：各浏览器对非标准协议的主机、路径拆法不一致
    const match = /^otpauth:\/\/([^/?#]*)\/?([^?#]*)(?:\?([^#]*))?/i.exec(input)
    if (!match) return fail('linkBad')
    const kind = match[1]!.toLowerCase()
    if (kind === 'hotp') return fail('hotp')
    if (kind !== 'totp') return fail('linkUnsupported')
    const params = new URLSearchParams(match[3] ?? '')
    const secret = params.get('secret')
    if (!secret) return fail('linkNoSecret')
    secretPart = secret
    fromLink = true

    const d = params.get('digits')
    if (d !== null) {
      if (!['6', '7', '8'].includes(d.trim())) return fail('digits', { d })
      digits = Number(d)
    }
    const p = params.get('period')
    if (p !== null) {
      const value = Number(p)
      if (!/^\d+$/.test(p.trim()) || value < 1 || value > 300) return fail('period', { p })
      period = value
    }
    const a = params.get('algorithm')
    if (a !== null) {
      const known = ALGORITHMS[a.toUpperCase().replace(/[^A-Z0-9]/g, '')]
      if (!known) return fail('algorithm', { a })
      algorithm = known
    }

    const label = decoded(match[2]!)
    const colon = label.indexOf(':')
    account = (colon < 0 ? label : label.slice(colon + 1)).trim()
    issuer = (params.get('issuer') ?? (colon < 0 ? '' : label.slice(0, colon))).trim()
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) {
    return fail('looksLink')
  }

  const secret = secretPart.replace(/[\s\-_]/g, '').replace(/=+$/, '').toUpperCase()
  // 位置按整理后的密钥数（从 1 开始）：不管原来怎么分组，说的都是同一个字符
  for (let i = 0; i < secret.length; i++) {
    if (!ALPHABET.includes(secret[i]!)) return fail('badChar', { i: i + 1, c: secret[i]! })
  }
  // 不到 8 个字符，或者 Base32 编不出来的长度（余 1、3、6）：都是没复制全
  if (secret.length < 8 || [1, 3, 6].includes(secret.length % 8)) return fail('incomplete', { n: secret.length })

  return { ok: true, secret, key: base32Decode(secret)!, digits, period, algorithm, issuer, account, fromLink, short: secret.length < 16 }
}
