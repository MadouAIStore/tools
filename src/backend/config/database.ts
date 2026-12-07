import { defineDatabaseConfig } from '@hazejs/orm'

import { databaseConfig } from '~/app/support/database.ts'
import { appEnv } from '~/app/support/env.ts'

export default defineDatabaseConfig(() => databaseConfig(appEnv(), { schema: 'database/schema', migrations: 'database/migrations' }))
