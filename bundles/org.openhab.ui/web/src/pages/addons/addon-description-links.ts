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

export function resolveAddonDescriptionLinks(body: string, docLinkUrl: string, websiteUrl: string): string {
  return body.replace(/<a href="([^"#][^"]*)"/gm, (match, href) => {
    try {
      const resolvedHref = resolveAddonDescriptionHref(href, docLinkUrl, websiteUrl)
      return `<a class="external" target="_blank" href="${resolvedHref}"`
    } catch {
      return match
    }
  })
}
