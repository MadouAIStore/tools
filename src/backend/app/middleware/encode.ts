import { Readable } from 'node:stream'

import type { MiddlewareHandler } from '@hazejs/core'
import { z } from 'zod'

import { AppError } from '~/app/support/exceptions.ts'

/**
 * 返回值编码（路由中间件 `vo`，排在最内层）：按路由 meta.response 的 Zod schema 编码，
 * 多余的字段被去掉、Date 转为字符串。返回 Response 或流时原样返回
 */
export const encodeResponse: MiddlewareHandler = async (ctx, next) => {
  const result = await next()
  if (result instanceof Response || result instanceof Readable) return result
  const schema = ctx.route?.meta.response as z.ZodType | undefined
  if (!schema) return result
  const encoded = z.safeEncode(schema, result)
  if (encoded.success) return encoded.data
  // 返回值与声明的 schema 不符是服务端的错误，不把内部数据带给前端
  ctx.logger.error(`response serialization failed: ${ctx.method} ${ctx.route?.path}`, encoded.error)
  throw new AppError(500, '服务器内部错误，请稍后再试', { code: 'internal_error' })
}
