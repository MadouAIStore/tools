import { boolean, jsonb, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'

import type { ResetEvent, ResetTool } from './reset-post.ts'

export const resetSources = pgTable('ai_reset_sources', {
  tool: varchar({ length: 12 }).$type<ResetTool>().primaryKey(),
  checkedAt: timestamp({ withTimezone: true }),
  failed: boolean().notNull().default(false),
  // 领取后到期即可重试；进程重启或抓取超时都不会一直占着。
  nextCheckAt: timestamp({ withTimezone: true }).notNull(),
  leaseId: uuid(),
  // 只在官方时间线全部读完、与事件一同提交时推进。
  timelineCursor: varchar({ length: 24 }),
})

export const resetPosts = pgTable('ai_reset_posts', {
  tool: varchar({ length: 12 }).$type<ResetTool>().notNull(),
  postId: varchar({ length: 24 }).notNull(),
  announcedAt: timestamp({ withTimezone: true }).notNull(),
  // 同一条公告可能同时确认上一轮并预告下一轮。已核验但未提到额度的发现候选只保留 ID。
  events: jsonb().$type<ResetEvent[]>().notNull(),
}, table => [primaryKey({ columns: [table.tool, table.postId] })])
