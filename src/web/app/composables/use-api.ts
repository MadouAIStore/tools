import { currentRequestLocale, translate } from '~/i18n'

/** 接口错误：后端统一返回 { statusCode, code, message, details } */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

/** 任意错误 → 展示给用户的文字 */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return translate(currentRequestLocale(), 'common.networkError')
}

type FetchOptions = NonNullable<Parameters<typeof $fetch>[1]>

type ApiOptions = Omit<FetchOptions, 'method' | 'body'> & {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: Record<string, unknown> | unknown[] | FormData | Blob
}

/** 调用后端接口（/api 由本站转发），出错时抛出 ApiError */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  try {
    // x-locale：后端按它给出中文或英文的错误说明（后台的请求总是中文）
    const headers = new Headers(options.headers as HeadersInit | undefined)
    if (!headers.has('x-locale')) headers.set('x-locale', currentRequestLocale())
    const config = useRuntimeConfig()
    const baseURL = String(config.public.apiBase || '/api')
    return await $fetch<T>(path, { baseURL, ...options, headers } as FetchOptions)
  } catch (error) {
    const response = (error as { response?: Response; data?: unknown }).response
    const data = (error as { data?: { code?: string; message?: string; details?: unknown } }).data
    if (response) {
      throw new ApiError(
        response.status,
        data?.code ?? 'error',
        data?.message ?? translate(currentRequestLocale(), 'common.requestFailed', { status: response.status }),
        data?.details,
      )
    }
    throw new ApiError(0, 'network_error', translate(currentRequestLocale(), 'common.networkError'))
  }
}
