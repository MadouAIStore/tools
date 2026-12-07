import { createToken } from '@hazejs/core'

import type { Database } from './database.ts'
import type { Env } from './env.ts'

/** 日志（pino 风格：`logger.info({ orderNo }, '说明')`，写到 hazejs 的 Logger） */
export interface Logger {
  info: (object: object | string, message?: string) => void
  warn: (object: object | string, message?: string) => void
  error: (object: object | string, message?: string) => void
}

/*
 * 基础设施的注入令牌（app/provider/AppProvider.ts 绑定），业务类用 `inject()` 取得：
 * `private readonly env = inject(AppEnv)`。业务类本身不需要登记：hazejs 的容器第一次使用时自动创建（单例）
 */

/** 校验后的环境变量 */
export const AppEnv = createToken<Env>('pay-card:env')
/** pino 风格的日志 */
export const AppLogger = createToken<Logger>('pay-card:logger')
/** 连接池本身（不是当前事务） */
export const DatabasePool = createToken<Database>('pay-card:db')
