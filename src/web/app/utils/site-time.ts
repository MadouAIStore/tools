import { shallowRef, watch } from 'vue'

/**
 * 站点时区的日子（后端 APP_TIMEZONE，经 /shop/site 的 timezone 带来，`plugins/site-time.ts` 在站点信息到了之后写进来）：
 * 后台按“今天”“近 7 天”筛选时，起点是站点时区的零点，和仪表盘、导出的“今天”是同一天——不按浏览器的时区（人在国外时会差一天）。
 * 站点信息还没到时用 Asia/Shanghai（APP_TIMEZONE 的默认值）。时区是响应式的：后台页面只在浏览器里渲染，
 * 打开时 /shop/site 多半还没回来，按默认时区算出的范围、格式化的时间在时区到了之后跟着重算
 * （要按它发请求的页面先 `await whenSiteTimeZoneKnown()`，见 pages/admin/orders.vue）
 */
export const DEFAULT_SITE_TIME_ZONE = 'Asia/Shanghai'

const zone = shallowRef(DEFAULT_SITE_TIME_ZONE)
/** 站点信息已经到了（或取不到、不再等了）：之后的时区就是站点的 */
const known = shallowRef(false)
let formatters: { zone: string; ymd: Intl.DateTimeFormat; clock: Intl.DateTimeFormat } | null = null

/** 换成站点的时区：不是有效的 IANA 名时不换（照旧用原来的） */
export function setSiteTimeZone(name: string | null | undefined) {
  if (!name || name === zone.value) return
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name })
  } catch {
    return
  }
  zone.value = name
}

/** 站点信息到了（plugins/site-time.ts 调用；取不到时也调，免得一直等） */
export function markSiteTimeZoneKnown() {
  known.value = true
}

/** 等到站点的时区：已经知道了立即返回，最多等 timeout 毫秒（站点信息取不到时按默认的时区） */
export function whenSiteTimeZoneKnown(timeout = 3000): Promise<void> {
  if (known.value) return Promise.resolve()
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer)
      stop()
      resolve()
    }
    const timer = setTimeout(done, timeout)
    const stop = watch(known, value => value && done())
  })
}

/** 现在按哪个时区算（响应式：在 computed、模板里读到的会在时区换了之后重算） */
export function siteTimeZone(): string {
  return zone.value
}

function formattersOf() {
  const current = zone.value
  if (formatters?.zone === current) return formatters
  formatters = {
    zone: current,
    ymd: new Intl.DateTimeFormat('en-CA', { timeZone: current, year: 'numeric', month: '2-digit', day: '2-digit' }),
    clock: new Intl.DateTimeFormat('en-US', {
      timeZone: current,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    }),
  }
  return formatters
}

/** 站点时区的今天：2026-11-14 */
export function siteToday(at = new Date()): string {
  return formattersOf().ymd.format(at)
}

/** 站点时区在某一刻比 UTC 快多少毫秒 */
function offsetAt(at: number): number {
  const parts = formattersOf().clock.formatToParts(new Date(at))
  const part = (type: string) => Number(parts.find(item => item.type === type)?.value)
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second')) - Math.floor(at / 1000) * 1000
}

/** 站点时区某一天（YYYY-MM-DD，默认今天）再往后 offsetDays 天的零点 */
export function siteDayStart(offsetDays = 0, day = siteToday()): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  const midnight = Date.UTC(year, month - 1, date + offsetDays)
  // 先按那一刻的时差挪一次，跨夏令时的那天再按挪过去之后的时差校正一次
  const first = midnight - offsetAt(midnight)
  return new Date(midnight - offsetAt(first))
}
