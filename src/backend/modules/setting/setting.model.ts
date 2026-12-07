import { jsonb, pgTable, timestamp, varchar } from 'drizzle-orm/pg-core'

export const settings = pgTable('settings', {
  key: varchar({ length: 64 }).primaryKey(),
  value: jsonb().notNull().default({}),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})
