import { defineConfig } from '@hazejs/core'
import { appEnv } from '~/app/support/env.ts'
const LEVELS = { fatal: 'error', error: 'error', warn: 'warn', info: 'info', debug: 'debug', trace: 'trace', silent: 'silent' } as const
export default defineConfig(() => ({ level: LEVELS[appEnv().LOG_LEVEL], format: appEnv().NODE_ENV === 'production' ? 'json' : 'pretty' }))
