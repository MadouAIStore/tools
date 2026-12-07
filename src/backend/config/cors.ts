import { defineCorsConfig } from '@hazejs/core'
import { appEnv } from '~/app/support/env.ts'
export default defineCorsConfig(() => ({ origin: appEnv().CORS_ORIGIN }))
