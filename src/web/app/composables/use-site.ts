/** Optional site origin override for share links in the standalone export. */
export function useSiteOrigin() {
  const config = useRuntimeConfig()
  return computed(() => String(config.public?.siteOrigin || (import.meta.client ? window.location.origin : '')))
}
