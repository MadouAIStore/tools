import { z } from 'zod'

import { plainIp } from './ip.ts'

/** 时间：服务内部是 Date，接口中是 ISO 8601 字符串（响应时由 vo 中间件按 schema 编码） */
export const IsoDateTime = z.codec(z.iso.datetime({ offset: true }), z.date(), {
  decode: value => new Date(value),
  encode: date => date.toISOString(),
})

/** 接口返回的 IP：以前记下的 IPv4 映射写法（::ffff:1.2.3.4）显示成普通的 IPv4 */
export const IpText = z.codec(z.string(), z.string(), {
  decode: value => value,
  encode: plainIp,
})

/** 路径中的数字 id */
export const IdParam = z.object({ id: z.coerce.number().int().positive().describe('id') })

export const Ok = z.object({ ok: z.literal(true) })

/** 金额：单位为分的非负整数 */
export const Cents = z.number().int().min(0).max(100_000_000)

/** 查询参数中的布尔值：'true' / '1' 为真 */
export const QueryFlag = z
  .enum(['true', 'false', '1', '0'])
  .transform(value => value === 'true' || value === '1')
