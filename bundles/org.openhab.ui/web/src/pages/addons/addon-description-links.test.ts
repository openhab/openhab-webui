import { describe, expect, it } from 'vitest'

import { resolveAddonDescriptionHref } from './addon-description-links'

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
    ['guide.md', '', 'guide']
  ])('resolves %s with doc link %s', (href, linkUrl, expected) => {
    expect(resolveAddonDescriptionHref(href, linkUrl, websiteUrl)).toBe(expected)
  })
})
