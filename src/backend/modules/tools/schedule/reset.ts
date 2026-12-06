import { defineSchedule } from '@hazejs/core'
import { DatabaseManager, Db } from '@hazejs/orm'

import { ResetSyncService } from '../reset/ResetSyncService.ts'

export default defineSchedule((s, app) => {
  s.call('sync-ai-resets', () => Db.withManager(app.make(DatabaseManager), () => app.make(ResetSyncService).syncDue()))
    .everyMinute()
    .withoutOverlapping()
})
