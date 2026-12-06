import { z } from 'zod'

const iso = z.iso.datetime({ offset: true })
// 限制 by 前的动作，免得把「登记/兑换截止」等其它动作的日期当作额度到账截止。
const resetAction = /\b(?:reset(?:ting|s)? (?:(?:all|your|the|Codex|ChatGPT|Gemini|Claude|AGY|usage|weekly|daily|rate|session) ){0,5}(?:quotas?|limits?)|(?:quotas?|limits?) (?:will be |will have been |are being )?reset|(?:global|quota) reset|we(?:'ll| will)? reset again|(?:quota reset|reset rollout) will (?:finish|complete|be complete|be completed))(?: for (?:everyone|all (?:paid )?users))?$/i
const endOfDay = /^(?:the )?(?:(?:end of (?:the )?day|EOD)(?: tomorrow)?|end of tomorrow|tomorrow (?:at (?:the )?)?(?:end of (?:the )?day|EOD))\s+\(?(PT|PST|PDT|Pacific Time|ET|EST|EDT|Eastern Time|UTC|GMT)\)?$/i
const fixedOffsets: Record<string, number> = { pst: -480, pdt: -420, est: -300, edt: -240, utc: 0, gmt: 0 }

function offsetMinutes(at: number, timeZone: string): number {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' }).formatToParts(at)
    .find(part => part.type === 'timeZoneName')?.value
  const offset = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(name ?? '')
  if (!offset) throw new Error(`无法解析 ${timeZone} 的 UTC 偏移`)
  return (offset[1] === '+' ? 1 : -1) * (Number(offset[2]) * 60 + Number(offset[3] ?? 0))
}

function endOfTomorrow(postedAt: number, zone: string): number {
  // PT/ET 按当地日期应用夏令时，PST/PDT 等明确的缩写则是固定偏移。
  const fixed = fixedOffsets[zone]
  const timeZone = zone === 'pt' || zone === 'pacific time' ? 'America/Los_Angeles' : 'America/New_York'
  const local = new Date(postedAt + (fixed ?? offsetMinutes(postedAt, timeZone)) * 60_000)
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 2)
  if (fixed !== undefined) return midnight - fixed * 60_000
  // 目标是后天当地 00:00。发帖到截止之间可能换为另一种偏移。
  const first = midnight - offsetMinutes(midnight, timeZone) * 60_000
  return midnight - offsetMinutes(first, timeZone) * 60_000
}

/** 只从已判为未来额度重置的同一句原文提取明确上界，无上界时保留空值。 */
export function resetDeadline(clause: string, postedAt: Date): string | undefined {
  if (/\b(?:around|roughly|about|approx(?:imately)?|hopefully|might|maybe|try to|aim to|if|unless|not|redeem|claim|expire\w*)\b/i.test(clause)) return
  const bound = /^(.*?)\s+\b(?:by|no later than)\s+(.+?)\s*[.!]?\s*$/i.exec(clause.trim())
  if (!bound) return
  const prefix = bound[1].replace(/\s+tomorrow$/i, '')
  if (!resetAction.test(prefix)) return
  const value = bound[2]
  let deadline: number
  if (iso.safeParse(value).success) deadline = Date.parse(value)
  else {
    const relative = endOfDay.exec(value)
    const tomorrow = /\btomorrow\b/i.test(value) || /\btomorrow$/i.test(bound[1]) || /^tomorrow,?\s+we\b/i.test(bound[1])
    if (!relative || !tomorrow) return
    deadline = endOfTomorrow(+postedAt, relative[1].toLowerCase())
  }
  return deadline > +postedAt ? new Date(deadline).toISOString() : undefined
}
