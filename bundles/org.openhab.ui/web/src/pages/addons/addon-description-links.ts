export function resolveAddonDescriptionHref(href: string, docLinkUrl: string, websiteUrl: string): string {
  const absoluteUrl = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)
  const rootRelativeUrl = href.startsWith('/')
  const baseUrl = absoluteUrl ? websiteUrl : rootRelativeUrl ? websiteUrl : docLinkUrl || 'http://localhost'
  const cleanUrl = new URL(href, baseUrl)

  if (!absoluteUrl) {
    cleanUrl.pathname = cleanUrl.pathname.replace(/\.md$/, '')
  }

  return absoluteUrl || rootRelativeUrl || docLinkUrl
    ? cleanUrl.href
    : `${cleanUrl.pathname.replace(/^\//, '')}${cleanUrl.search}${cleanUrl.hash}`
}
