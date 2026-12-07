import { defineOpenAPIConfig } from '@hazejs/core'

import { appEnv } from '~/app/support/env.ts'
import { openApiConfig } from '~/app/support/http/openapi.ts'

export default defineOpenAPIConfig(() => ({ ...openApiConfig, enabled: appEnv().DOCS_ENABLED }))
