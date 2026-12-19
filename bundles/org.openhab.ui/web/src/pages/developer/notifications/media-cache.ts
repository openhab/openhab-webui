// Stored attachments never change, so the page keeps the most recent ones instead of fetching them again on every refresh.
const CACHE_SIZE = 50
const cache = new Map<string, string>()

export function cachedMedia(id: string): string | undefined {
  return cache.get(id)
}

export function rememberMedia(id: string, dataUrl: string) {
  cache.delete(id)
  cache.set(id, dataUrl)
  if (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
}

export function forgetMedia(id: string) {
  cache.delete(id)
}
