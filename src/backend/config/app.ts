import { defineConfig } from '@hazejs/core'

import { appEnv } from '~/app/support/env.ts'

export default defineConfig(() => ({
  name: 'madouai-tools',
  debug: false,
  trustProxy: appEnv().TRUST_PROXY,
  response: { envelope: false },
  bodyLimit: 4 * 1024 * 1024,
  shutdownTimeout: '8s',
}))
