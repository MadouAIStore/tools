/**
 * 工具页底部“相关阅读 / 相关商品”取哪些：每个工具配几个对口的词，从现有的商品、教程与博客里按词挑，挑不出就不显示——
 * 不再固定放前几个（用 2FA 的人曾看到“商户入驻”）。
 * 词不分大小写，按“包含”比对：商品比分类名与商品名，教程比标题，博客比标题与标签
 */
export interface ToolRelated {
  products: string[]
  articles: string[]
}

export type ToolKey = 'totp' | 'outlook' | 'gmail' | 'ai-reset'

/** 成品账号、AI 订阅一类 */
const ACCOUNTS = ['成品号', '成品', '账号', '订阅号', 'AI 订阅', 'Claude', 'ChatGPT', 'Gmail', 'Outlook', 'account']

export const TOOL_RELATED: Record<ToolKey, ToolRelated> = {
  'ai-reset': { products: ['Codex', 'ChatGPT', 'Claude', 'Gemini'], articles: ['额度', '重置卡', 'quota', 'reset credit'] },
  totp: { products: ACCOUNTS, articles: ['2FA', '两步验证', '验证码', 'two-factor'] },
  // Outlook 取件只对微软邮箱：不复用 ACCOUNTS（会挑到附带 Gmail 的 Claude 成品号），也不用“验证码”（会挑到讲 2FA 算法的文章）
  outlook: { products: ['Outlook', 'Hotmail', '微软邮箱', 'Microsoft'], articles: ['Outlook', 'Hotmail', '取件', '收信', '邮箱'] },
  // Gmail 取件同理：只挑 Gmail / Google 邮箱的商品与文章
  gmail: { products: ['Gmail', '谷歌邮箱', 'Google 邮箱', 'Google 账号'], articles: ['Gmail', 'Google', '应用专用密码', 'IMAP', '取件', '收信', '邮箱'] },
}

/** 买家工具页上不放给商户看的教程（商户入驻之类） */
const SELLER_ONLY = /商户|商家|入驻|merchant|seller/i

export function matchesAny(text: string, words: string[]) {
  const value = text.toLowerCase()
  return words.some(word => value.includes(word.toLowerCase()))
}

export function isSellerDoc(category: string, title: string) {
  return SELLER_ONLY.test(category) || SELLER_ONLY.test(title)
}
