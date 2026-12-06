export function absoluteUrl(origin: string, path: string) {
  if (!origin) return path
  return new URL(path, origin).href
}
