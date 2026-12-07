/** “::ffff:1.2.3.4”（IPv6 监听时 IPv4 来的连接）→ “1.2.3.4”；别的原样返回 */
export function plainIp(ip: string): string {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip)
  return mapped ? mapped[1]! : ip
}
