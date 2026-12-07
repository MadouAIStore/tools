import { createHash, randomBytes, randomInt } from 'node:crypto'

/** URL 安全的随机令牌（默认 32 字节） */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

/** 随机数字串（订单号的尾部） */
export function randomDigits(length: number): string {
  let out = ''
  for (let i = 0; i < length; i++) out += randomInt(0, 10)
  return out
}
