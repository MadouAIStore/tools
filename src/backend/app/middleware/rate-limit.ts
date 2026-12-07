import type { RateLimitStore, ThrottleLimiter } from '@hazejs/core'

/** 路由可以声明的限流（每分钟次数）：config/throttle.ts 为每个值定义一条命名规则 `per-minute-<次数>` */
export const PER_MINUTE = [10, 20, 60, 120] as const
export type PerMinute = (typeof PER_MINUTE)[number]

/** `rateLimit: { max: 20, timeWindow: '1 minute' }` → `throttle:per-minute-20` */
export function throttleRule({ max, timeWindow }: { max: number; timeWindow: string }): string {
  if (timeWindow !== '1 minute' || !PER_MINUTE.includes(max as PerMinute)) {
    throw new Error(`没有对应的限流规则：${max} 次 / ${timeWindow}（可用：每分钟 ${PER_MINUTE.join('、')} 次）`)
  }
  return `throttle:per-minute-${max}`
}

/**
 * 命名限流规则：按 IP 计数，每条路由各自计数（键里带路由的路径模式），超过时 hazejs 抛出 429，
 * 错误处理返回“请 N 秒后再试”
 */
export function perMinuteLimiters(): Record<string, ThrottleLimiter> {
  return Object.fromEntries(
    PER_MINUTE.map(max => [
      `per-minute-${max}`,
      { max, window: 60, key: ctx => `${ctx.method} ${ctx.route?.path ?? ctx.path}:${ctx.ip ?? 'unknown'}` },
    ]),
  )
}

/**
 * 计数存储：每个应用实例一份（进程内、固定窗口）。
 * 不用 hazejs 默认的进程级存储：测试中同一进程会启动多个应用，计数不能互相影响
 */
export function localRateLimitStore(): RateLimitStore {
  const hits = new Map<string, { count: number; resetAt: number }>()
  return {
    async hit(key, windowSeconds) {
      const now = Date.now()
      let entry = hits.get(key)
      if (!entry || entry.resetAt <= now) {
        if (hits.size > 10_000) for (const [name, item] of hits) if (item.resetAt <= now) hits.delete(name)
        entry = { count: 0, resetAt: now + windowSeconds * 1000 }
        hits.set(key, entry)
      }
      entry.count += 1
      return { ...entry }
    },
    async reset(key) {
      hits.delete(key)
    },
  }
}
