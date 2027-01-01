import { getBasicCredentials } from '@/js/openhab/auth'

export type IconType = 'svg' | 'png'

/**
 * Convert a Blob to a data URL.
 * @param blob
 */
async function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read blob as data URL: ' + reader.error?.toString()))
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(blob)
  })
}

/**
 * Check whether a URL has the same origin as Main UI, i.e. whether it is served by openHAB (or the reverse proxy in front of it).
 * @param url absolute URL or URL relative to the current document
 */
function isSameOrigin(url: string): boolean {
  try {
    return new URL(url, document.baseURI).origin === window.location.origin
  } catch {
    return false
  }
}

/**
 * Fetch a URL with basic authentication if needed (i.e. behind reverse proxy) and return the result as a data URL.
 * If basic authentication is not needed, the URL is returned directly, as neither the IconServlet at `/icon` nor Jetty at `/static` require auth.
 * The URL is also returned directly if it belongs to another server, as the credentials must only be sent to openHAB.
 * @param url
 */
async function fetchWithAuth(url: string): Promise<string> {
  const creds = getBasicCredentials()

  // If no credentials or not our own server, return the URL (async function wraps it in a Promise)
  if (!creds || !isSameOrigin(url)) return url

  const headers = new Headers({
    Authorization: 'Basic ' + btoa(`${creds.id}:${creds.password}`)
  })

  const resp = await fetch(url, { method: 'GET', headers, credentials: 'same-origin' })

  if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText || 'Unknown error'}`)

  const blob = await resp.blob()
  return blobToDataURL(blob)
}

export default {
  getIcon: async (icon: string, format: IconType = 'svg', state?: string, iconSet?: string) => {
    const params = new URLSearchParams({ format, anyFormat: 'true' })
    if (state) params.append('state', state)
    if (iconSet) params.append('iconset', iconSet)

    return fetchWithAuth(`/icon/${icon}?${params.toString()}`)
  },
  getImage: async (url: string) => {
    return fetchWithAuth(url)
  }
}
