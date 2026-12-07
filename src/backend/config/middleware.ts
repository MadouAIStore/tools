import { defineMiddlewareConfig } from '@hazejs/core'

import { encodeResponse } from '~/app/middleware/encode.ts'
import { appEnv } from '~/app/support/env.ts'

export default () => defineMiddlewareConfig({
  global: ['secureHeaders', ...(appEnv().CORS_ORIGIN.length ? ['cors'] : [])],
  alias: { vo: encodeResponse },
})
