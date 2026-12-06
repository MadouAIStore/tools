import { z } from 'zod'

import { IsoDateTime } from '~/app/support/http/schemas.ts'

const Tool = z.enum(['codex', 'claude', 'gemini'])
const BilingualText = z.object({ 'zh-CN': z.string(), en: z.string() })
export const ResetFeedVo = z.object({
  events: z.array(z.object({
    id: z.string(),
    tool: Tool,
    announcedAt: z.iso.datetime({ offset: true }),
    expectedBy: z.iso.datetime({ offset: true }).optional(),
    kind: z.enum(['reset', 'credit']),
    stage: z.enum(['announced', 'started', 'completed', 'issued', 'reported']),
    audience: BilingualText,
    details: BilingualText,
    sourceUrl: z.url(),
    sourceName: z.string(),
    excerpt: z.string().optional(),
    scopeSourceUrl: z.url().optional(),
  })),
  sources: z.array(z.object({ tool: Tool, checkedAt: IsoDateTime.nullable(), stale: z.boolean() })),
  intervalMinutes: z.number().int().positive(),
})
