function normalizeAddonDescriptionDocLinkUrl(docLinkUrl: string): string {
  return docLinkUrl ? docLinkUrl.replace(/\/?$/, '/') : ''
}

export function resolveAddonDescriptionHref(href: string, docLinkUrl: string, websiteUrl: string): string {
  const absoluteUrl = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)
  const rootRelativeUrl = href.startsWith('/')
  const normalizedDocLinkUrl = normalizeAddonDescriptionDocLinkUrl(docLinkUrl)
  const baseUrl = absoluteUrl ? websiteUrl : rootRelativeUrl ? websiteUrl : normalizedDocLinkUrl || 'http://localhost'
  const cleanUrl = new URL(href, baseUrl)

  if (!absoluteUrl) {
    cleanUrl.pathname = cleanUrl.pathname.replace(/\.md$/, '')
  }

  return absoluteUrl || rootRelativeUrl || docLinkUrl
    ? cleanUrl.href
    : `${cleanUrl.pathname.replace(/^\//, '')}${cleanUrl.search}${cleanUrl.hash}`
}

export function resolveAddonDescriptionLinks(body: string, docLinkUrl: string, websiteUrl: string): string {
  return body.replace(/<a href="([^"#][^"]*)"/gm, (match: string, href: string) => {
    try {
      const resolvedHref = resolveAddonDescriptionHref(href, docLinkUrl, websiteUrl)
      return `<a class="external" target="_blank" href="${resolvedHref}"`
    } catch {
      return match
    }
  })
}
