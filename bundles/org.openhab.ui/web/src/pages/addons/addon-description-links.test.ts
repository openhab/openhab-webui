import { describe, expect, it } from 'vitest'

import { resolveAddonDescriptionHref, resolveAddonDescriptionLinks } from './addon-description-links'

describe('resolveAddonDescriptionHref', () => {
  const websiteUrl = 'https://www.openhab.org'
  const docLinkUrl = 'https://www.openhab.org/addons/bindings/zwave/'

  it.each([
    ['https://example.com/guide.md', docLinkUrl, 'https://example.com/guide.md'],
    ['http://example.com/guide.md', docLinkUrl, 'http://example.com/guide.md'],
    ['//example.com/guide.md', docLinkUrl, 'https://example.com/guide.md'],
    ['mailto:example@openhab.org', docLinkUrl, 'mailto:example@openhab.org'],
    ['/docs/guide.md', docLinkUrl, 'https://www.openhab.org/docs/guide'],
    ['guide.md', docLinkUrl, 'https://www.openhab.org/addons/bindings/zwave/guide'],
    ['./guide.md', docLinkUrl, 'https://www.openhab.org/addons/bindings/zwave/guide'],
    ['../guide.md', docLinkUrl, 'https://www.openhab.org/addons/bindings/guide'],
    ['guide.md?lang=en#setup', docLinkUrl, 'https://www.openhab.org/addons/bindings/zwave/guide?lang=en#setup'],
    ['guide.md', 'https://www.openhab.org/addons/bindings/zwave', 'https://www.openhab.org/addons/bindings/zwave/guide'],
    ['guide.md', '', 'guide']
  ])('resolves %s with doc link %s', (href, linkUrl, expected) => {
    expect(resolveAddonDescriptionHref(href, linkUrl, websiteUrl)).toBe(expected)
  })
})

describe('resolveAddonDescriptionLinks', () => {
  const websiteUrl = 'https://www.openhab.org'
  const docLinkUrl = 'https://www.openhab.org/addons/bindings/zwave/'

  it('preserves malformed links and continues resolving valid links', () => {
    const body = '<p><a href="https://">Malformed</a> and <a href="https://example.com/guide.md">Guide</a></p>'

    expect(resolveAddonDescriptionLinks(body, docLinkUrl, websiteUrl)).toBe(
      '<p><a href="https://">Malformed</a> and <a class="external" target="_blank" href="https://example.com/guide.md">Guide</a></p>'
    )
  })
})
