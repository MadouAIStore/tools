import { defineScheduleConfig } from '@hazejs/core'

import { appEnv } from '~/app/support/env.ts'

export default defineScheduleConfig(() => ({ timezone: appEnv().APP_TIMEZONE, runInServer: appEnv().NODE_ENV !== 'test' }))
