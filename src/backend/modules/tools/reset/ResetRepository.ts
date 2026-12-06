import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm'

import { Repository } from '~/app/support/database.ts'

import type { ResetTool } from './reset-post.ts'
import { resetPosts, resetSources } from './reset.model.ts'

type SyncResult = Pick<typeof resetSources.$inferInsert, 'failed' | 'nextCheckAt' | 'checkedAt' | 'timelineCursor'>
type SavedPost = typeof resetPosts.$inferInsert

export class ResetRepository extends Repository {
  sources() {
    return this.db.select().from(resetSources)
  }

  async events() {
    const rows = await this.db.select({ events: resetPosts.events }).from(resetPosts)
      .where(sql`jsonb_array_length(${resetPosts.events}) > 0`)
      .orderBy(desc(resetPosts.announcedAt), asc(resetPosts.tool), desc(resetPosts.postId))
    return rows.flatMap(row => row.events)
  }

  async known(tool: ResetTool) {
    const rows = await this.db.select({ id: resetPosts.postId }).from(resetPosts).where(eq(resetPosts.tool, tool))
    return new Set(rows.map(row => row.id))
  }

  async claim(tool: ResetTool, leaseId: string, now: Date, expires: Date) {
    const [row] = await this.db.insert(resetSources).values({ tool, leaseId, nextCheckAt: expires })
      .onConflictDoUpdate({
        target: resetSources.tool,
        set: { leaseId, nextCheckAt: expires },
        setWhere: lte(resetSources.nextCheckAt, now),
      }).returning({ cursor: resetSources.timelineCursor })
    return row
  }

  async finish(tool: ResetTool, leaseId: string, values: SyncResult, posts: SavedPost[], fullTimeline: boolean) {
    const accepted = await this.db.update(resetSources).set({ ...values, leaseId: null })
      .where(and(eq(resetSources.tool, tool), eq(resetSources.leaseId, leaseId))).returning({ tool: resetSources.tool })
    // 有新进程已重新领取，丢弃旧结果；互不推进游标或覆盖核对时间。
    if (!accepted.length || !posts.length) return
    if (!fullTimeline) {
      // 公开嵌入的长帖可能只显示前半，不能覆盖之前已完整核对的公告。
      await this.db.insert(resetPosts).values(posts).onConflictDoNothing()
      return
    }

    // 同一 ID 从授权时间线读到完整原文后，替换它的旧解析，其他历史帖子原样保留。
    const confirmed = posts.filter(post => post.events.length)
    if (confirmed.length) {
      await this.db.insert(resetPosts).values(confirmed).onConflictDoUpdate({
        target: [resetPosts.tool, resetPosts.postId],
        set: { events: sql`excluded.events`, announcedAt: sql`excluded.announced_at` },
      })
    }
    // 若完整原文排除了旧事件，清除该帖的旧解析；不将无关的日常动态批量写入公告库。
    const unrelated = posts.filter(post => !post.events.length).map(post => post.postId)
    if (unrelated.length) await this.db.update(resetPosts).set({ events: [] })
      .where(and(eq(resetPosts.tool, tool), inArray(resetPosts.postId, unrelated)))
  }
}
