import { describe, expect, it } from 'vitest'

import { isCardExcluded } from './home-tabs'

describe('cards of the Home page', () => {
  it('leaves out the cards an administrator took off the tab', () => {
    const home = { slots: { equipment: [{ component: 'oh-home-page-tab', config: { excludedCards: ['Window'] } }] } }
    expect(isCardExcluded(home, 'equipment', 'Window')).toBe(true)
    expect(isCardExcluded(home, 'equipment', 'Lightbulb')).toBe(false)
    expect(isCardExcluded(home, 'properties', 'Window')).toBe(false)
  })

  it('shows every card without a stored page or a setting of the tab', () => {
    expect(isCardExcluded(null, 'equipment', 'Window')).toBe(false)
    expect(isCardExcluded({ slots: { equipment: [] } }, 'equipment', 'Window')).toBe(false)
  })
})
