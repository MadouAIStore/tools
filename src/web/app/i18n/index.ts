import en from './en'
import zhCN from './zh-cn'

/**
 * 界面语言：商城（前台）可以切换中文 / 英文，后台只有中文。
 * 文案在 i18n/zh-cn.ts（基准）与 i18n/en.ts（类型为 typeof zhCN，少一个键就报错），按路径取：t('product.buy')，
 * 参数写成 {name}：t('order.left', { count: 3 })。
 * 单复数（英文用）：文案写成 '{count} order | {count} orders'（两种：1 与其他）或 'no orders | one order | {count} orders'（0、1、其他），
 * 按参数 count 选一段（没有 count 时看 n，再看 minutes：'{minutes} minute | {minutes} minutes'）；中文一般不用写
 */
export type Locale = 'zh-CN' | 'en'
export const LOCALES: { value: Locale; label: string; short: string }[] = [
  { value: 'zh-CN', label: '简体中文', short: '中' },
  { value: 'en', label: 'English', short: 'EN' },
]
export const DEFAULT_LOCALE: Locale = 'zh-CN'
export const LOCALE_COOKIE = 'madou-locale'

export type Messages = typeof zhCN
export const MESSAGES: Record<Locale, Messages> = { 'zh-CN': zhCN, en }

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>
}[keyof T & string]
/** 文案的路径，如 'product.buy' */
export type MessageKey = Leaves<Messages>

export function isLocale(value: unknown): value is Locale {
  return value === 'zh-CN' || value === 'en'
}

/** 按 Accept-Language / navigator.language 猜：英文环境用英文，其余用中文 */
export function guessLocale(language: string | null | undefined): Locale {
  return language && /^en\b/i.test(language.trim()) ? 'en' : DEFAULT_LOCALE
}

export function translate(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  let node: unknown = MESSAGES[locale]
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part]
  const text = plural(typeof node === 'string' ? node : key, params?.count ?? params?.n ?? params?.minutes)
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match)) : text
}

/** 按数量挑写法（英文的单复数：'1 order | {count} orders'）：数量可以是数字，也可以是已经格式化过的数字（1,200） */
function plural(text: string, value: string | number | undefined): string {
  if (!text.includes(' | ')) return text
  const count = typeof value === 'number' ? value : typeof value === 'string' && /^\d[\d,]*$/.test(value) ? Number(value.replace(/,/g, '')) : Number.NaN
  if (Number.isNaN(count)) return text.split(' | ').at(-1)!
  const forms = text.split(' | ')
  const index = forms.length >= 3 ? (count === 0 ? 0 : count === 1 ? 1 : 2) : count === 1 ? 0 : 1
  return forms[Math.min(index, forms.length - 1)]!
}

// 接口请求带上当前语言（x-locale），后端据此给出英文的错误说明。
// 请求可能发生在组件外（事件回调中），所以由插件维护这一份当前值，而不是在 api() 里读 useState
let requestLocale: Locale = DEFAULT_LOCALE
export const setRequestLocale = (locale: Locale) => (requestLocale = locale)
export const currentRequestLocale = () => requestLocale
