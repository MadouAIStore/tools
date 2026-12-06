import { randomUUID } from 'node:crypto'

import { inject } from '@hazejs/core'

import { AppEnv, AppLogger } from '~/app/support/container.ts'
import { TransactionManager } from '~/app/support/database.ts'

import { discoverResetPosts } from './discovery.ts'
import { resetEventsOf, type OfficialResetPost, type ResetTool } from './reset-post.ts'
import { ResetRepository } from './ResetRepository.ts'
import { readResetTimeline } from './x-timeline.ts'

const TOOLS = ['codex', 'claude', 'gemini'] as const
const INTERVAL_MINUTES = 15
const RETRY_MINUTES = 5
const LEASE_MINUTES = 10
const afterMinutes = (time: Date, minutes: number) => new Date(time.getTime() + minutes * 60_000)

export class ResetSyncService {
  private readonly repo = inject(ResetRepository)
  private readonly tx = inject(TransactionManager)
  private readonly env = inject(AppEnv)
  private readonly logger = inject(AppLogger)

  async feed() {
    const [events, saved] = await Promise.all([this.repo.events(), this.repo.sources()])
    const now = Date.now()
    const sources = TOOLS.map(tool => {
      const row = saved.find(source => source.tool === tool)
      const checkedAt = row?.checkedAt ?? null
      const stale = !checkedAt || !!row?.failed || afterMinutes(checkedAt, INTERVAL_MINUTES * 2).getTime() <= now
      return { tool, checkedAt, stale }
    })
    return { events, sources, intervalMinutes: INTERVAL_MINUTES }
  }

  async syncDue() {
    await Promise.all(TOOLS.map(tool => this.syncTool(tool)))
  }

  private async syncTool(tool: ResetTool) {
    const now = new Date()
    const lease = randomUUID()
    const claim = await this.repo.claim(tool, lease, now, afterMinutes(now, LEASE_MINUTES))
    if (!claim) return

    const bearer = this.env.MADOU_RESET_X_BEARER
    let failure: Error | undefined
    let posts: OfficialResetPost[] = []
    try {
      posts = bearer
        ? await readResetTimeline(tool, claim.cursor, bearer)
        : await discoverResetPosts(tool, await this.repo.known(tool), fetch, error => { failure = error })
    } catch (error) {
      failure = error instanceof Error ? error : new Error('读取额度公告失败')
    }

    // 发现源漏读个别候选时仍保存已核验的部分，但保留原成功时间，下次重查失败项。
    // 同一 ID 可能从多个发现入口或分页出现，保留原文较全的一份。
    const unique = new Map<string, OfficialResetPost>()
    for (const post of posts) {
      const previous = unique.get(post.id)
      if (!previous || post.text.length > previous.text.length) unique.set(post.id, post)
    }
    const records = [...unique.values()].map(post => ({
      tool, postId: post.id, announcedAt: new Date(post.announcedAt), events: resetEventsOf(post),
    }))
    let cursor = claim.cursor
    if (bearer && !failure) {
      for (const post of posts) if (cursor === null || BigInt(post.id) > BigInt(cursor)) cursor = post.id
    }
    const finished = new Date()
    await this.tx.run(() => this.repo.finish(tool, lease, {
      failed: !!failure,
      nextCheckAt: afterMinutes(finished, failure ? RETRY_MINUTES : INTERVAL_MINUTES),
      ...(failure ? {} : { checkedAt: finished, timelineCursor: cursor }),
    }, records, !!bearer))
    if (failure) this.logger.warn({ tool, message: failure.message }, '读取额度公告未全部完成，将重试')
  }
}
