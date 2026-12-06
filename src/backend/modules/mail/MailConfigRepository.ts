import { eq, sql } from 'drizzle-orm'

import { Repository } from '~/app/support/database.ts'

import { settings } from '../setting/setting.model.ts'

const KEY = 'mail'

export class MailConfigRepository extends Repository {
  async read(): Promise<unknown> {
    const [row] = await this.db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY))
    return row?.value
  }

  async write(value: unknown): Promise<void> {
    await this.db
      .insert(settings)
      .values({ key: KEY, value })
      .onConflictDoUpdate({ target: settings.key, set: { value: sql`excluded.value`, updatedAt: new Date() } })
  }
}
