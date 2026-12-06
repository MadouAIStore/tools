import type { Locale, MessageKey } from '~/i18n'
import { LOCALE_COOKIE, translate } from '~/i18n'

const ADMIN_PATH = '/admin'

/** 用户选的语言（cookie，服务端渲染时也能读到；没选过时插件按浏览器的语言猜） */
export function useLocaleSetting() {
  return useState<Locale>('locale', () => 'zh-CN')
}

/** 后台只有中文：在后台的页面里一律按中文显示（共用的控件也是） */
export function isAdminPath(path: string) {
  return path === ADMIN_PATH || path.startsWith(`${ADMIN_PATH}/`)
}

/**
 * 文案：const { t, locale, setLocale } = useI18n()；locale 为实际使用的语言（后台为中文）
 */
export function useI18n() {
  const setting = useLocaleSetting()
  const route = useRoute()
  const locale = computed<Locale>(() => (isAdminPath(route.path) ? 'zh-CN' : setting.value))
  const cookie = useCookie<Locale | null>(LOCALE_COOKIE, { default: () => null, sameSite: 'lax', maxAge: 365 * 24 * 3600 })
  return {
    locale,
    t: (key: MessageKey, params?: Record<string, string | number>) => translate(locale.value, key, params),
    setLocale(value: Locale) {
      setting.value = value
      cookie.value = value
    },
  }
}
