import {
  ExceptionHandler,
  HTTPError,
  NotFoundException,
  TooManyRequestsException,
  ValidationException,
} from '@hazejs/core'
import type { HttpContext } from '@hazejs/core'

import { AppError } from '../exceptions.ts'

export interface ErrorBody {
  statusCode: number
  code: string
  message: string
  details?: unknown
}

/** JSON error responses used by the standalone public tools API. */
export class AppExceptionHandler extends ExceptionHandler {
  override shouldReport(error: unknown): boolean {
    if (error instanceof AppError) return error.statusCode >= 500
    return super.shouldReport(error)
  }

  override render(error: unknown, ctx: HttpContext): ErrorBody {
    const body = errorBody(error, ctx)
    ctx.status(body.statusCode)
    if (HTTPError.isError(error)) error.headers?.forEach((value, key) => ctx.setHeader(key, value))
    return body
  }
}

function errorBody(error: unknown, ctx: HttpContext): ErrorBody {
  if (error instanceof AppError) {
    return { statusCode: error.statusCode, code: error.code, message: error.message, ...(error.details === undefined ? {} : { details: error.details }) }
  }
  if (error instanceof ValidationException) {
    const details = error.issues.map(issue => ({
      path: [issue.target, ...(issue.path ? issue.path.split('.') : [])].filter(Boolean).join('.'),
      message: issue.message,
    }))
    return { statusCode: 400, code: 'validation_error', message: details.map(issue => `${issue.path}: ${issue.message}`).join('; '), details }
  }
  if (error instanceof NotFoundException) return { statusCode: 404, code: 'route_not_found', message: `接口不存在：${ctx.method} ${ctx.url.pathname}` }
  if (error instanceof TooManyRequestsException) {
    const after = Number(error.headers?.get('retry-after') ?? 60)
    return { statusCode: 429, code: 'too_many_requests', message: `请求过于频繁，请 ${after} 秒后再试` }
  }
  if (HTTPError.isError(error) && error.status < 500) {
    if (error.status === 400 && /json/i.test(error.message)) return { statusCode: 400, code: 'bad_request', message: '请求体不是合法的 JSON' }
    if (error.status === 413) return { statusCode: 413, code: 'payload_too_large', message: '请求体超过大小上限' }
    return { statusCode: error.status, code: 'bad_request', message: error.message }
  }
  return { statusCode: 500, code: 'internal_error', message: '服务器内部错误，请稍后再试' }
}
