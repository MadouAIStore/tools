/**
 * 业务错误：状态码 + 说明，错误处理统一返回 `{ statusCode, code, message, details }`。
 * 说明直接展示给用户，写成可以照着改正的样子
 */
export class AppError extends Error {
  override name = 'AppError'
  readonly statusCode: number
  /** 机器可读的错误码，前端按它分支处理 */
  readonly code: string
  readonly details?: unknown

  constructor(statusCode: number, message: string, options: { code?: string; details?: unknown } = {}) {
    super(message)
    this.statusCode = statusCode
    this.code = options.code ?? defaultCode(statusCode)
    this.details = options.details
  }
}

function defaultCode(status: number): string {
  switch (status) {
    case 400:
      return 'bad_request'
    case 401:
      return 'unauthorized'
    case 403:
      return 'forbidden'
    case 404:
      return 'not_found'
    case 409:
      return 'conflict'
    case 429:
      return 'too_many_requests'
    default:
      return 'error'
  }
}

type Options = { code?: string; details?: unknown }

export const badRequest = (message: string, options?: Options) => new AppError(400, message, options)
export const unauthorized = (message: string, code?: string) => new AppError(401, message, { code })
export const forbidden = (message: string, code?: string) => new AppError(403, message, { code })
export const notFound = (message: string) => new AppError(404, message)
export const conflict = (message: string, options?: Options) => new AppError(409, message, options)
