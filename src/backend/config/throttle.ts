import { defineThrottleConfig } from '@hazejs/core'
import { localRateLimitStore, perMinuteLimiters } from '~/app/middleware/rate-limit.ts'
export default defineThrottleConfig(() => ({ store: localRateLimitStore(), limiters: perMinuteLimiters() }))
