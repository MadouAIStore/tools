import { z } from 'zod'

const Flag = z.enum(['true', 'false', '1', '0', 'yes', 'no', '']).transform(value => ['true', '1', 'yes'].includes(value))

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().regex(/^(postgres(ql)?:\/\/|memory:\/\/)/, 'DATABASE_URL must be a postgres:// URL or memory://').default('memory://'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).default(10),
  APP_TIMEZONE: z.string().default('Asia/Shanghai'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(16556),
  CORS_ORIGIN: z.string().default('').transform(value => value.split(',').map(item => item.trim()).filter(Boolean)),
  TRUST_PROXY: Flag.default(false),
  AUTO_MIGRATE: Flag.default(true),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DOCS_ENABLED: Flag.optional(),
  MADOU_RESET_X_BEARER: z.string().trim().optional(),
  MAIL_CONFIG_JSON: z.string().trim().default('{}'),
}).transform(env => ({ ...env, DOCS_ENABLED: env.DOCS_ENABLED ?? env.NODE_ENV !== 'production' }))

export type Env = z.output<typeof EnvSchema>

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = EnvSchema.safeParse(source)
  if (result.success) return result.data
  const lines = result.error.issues.map(issue => `  - ${issue.path.join('.')}: ${issue.message}`)
  throw new Error(`Invalid backend environment:\n${lines.join('\n')}`)
}

export function appEnv(): Env {
  return loadEnv(process.env)
}

export function isMemoryDatabase(url: string): boolean {
  return url.startsWith('memory://')
}
