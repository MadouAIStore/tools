import { defineProvider } from '@hazejs/core'
import type { Logger } from '@hazejs/core'
import { DatabaseManager, Db, runMigrations } from '@hazejs/orm'
import { files } from 'virtual:haze/migrations'

import { AppEnv, AppLogger, DatabasePool } from '~/app/support/container.ts'
import type { Logger as PinoStyleLogger } from '~/app/support/container.ts'
import type { Database } from '~/app/support/database.ts'
import { appEnv } from '~/app/support/env.ts'
import { closeAllImap } from '~/modules/mail/imap-pool.ts'

function pinoStyle(logger: () => Logger): PinoStyleLogger {
  const write = (level: 'info' | 'warn' | 'error') => (object: object | string, message?: string) =>
    typeof object === 'string' ? logger()[level](object) : logger()[level](message ?? '', object)
  return { info: write('info'), warn: write('warn'), error: write('error') }
}

/** Runtime bindings and migration boot for the standalone tools API. */
export default defineProvider({
  register(container, app) {
    container.instance(AppEnv, appEnv())
    container.instance(AppLogger, pinoStyle(() => app.logger))
    container.singleton(DatabasePool, () => app.make(DatabaseManager).connectionSync().db as Database)
  },
  boot: app =>
    Db.withManager(app.make(DatabaseManager), async () => {
      await app.make(DatabaseManager).connection()
      if (app.make(AppEnv).AUTO_MIGRATE) await runMigrations({ files, modules: false })
    }),
  shutdown: () => closeAllImap(),
})
