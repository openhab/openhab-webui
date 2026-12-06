import { describe, expect, it } from 'vitest'

import { isCompact, planBar, type BarItem } from './topbar-plan'

const item = (key: string, priority: number, value = '1', word = ''): BarItem => ({ key, value, word, priority })

describe('planBar', () => {
  const items = [
    item('grid', 7, '2.4 kW', 'buying'),
    item('lights', 10, '4', 'on'),
    item('windows', 6, '2', 'open'),
    item('temperature', 15, '21.1°'),
    item('alarms', 1, '1', 'active'),
    item('plugs', 13, '3', 'on')
  ]

  it('shows everything with words when there is room', () => {
    const plan = planBar(items, 2000, false)
    expect(plan).toMatchObject({ words: true, hidden: 0 })
    expect(plan.keys.size).toBe(items.length)
  })

  it('drops the words before any chip', () => {
    const plan = planBar(items, 400, false)
    expect(plan).toMatchObject({ words: false, hidden: 0 })
    expect(plan.keys.size).toBe(items.length)
  })

  it('keeps the chips with the lowest priority and counts the rest', () => {
    const plan = planBar(items, 190, true)
    expect(plan.hidden).toBeGreaterThan(0)
    expect(plan.keys.size + plan.hidden).toBe(items.length)
    expect(plan.keys.has('alarms')).toBe(true)
    expect(plan.keys.has('temperature')).toBe(false)
  })

  it('never keeps a chip of a higher number while dropping a lower one', () => {
    for (let width = 40; width < 400; width += 10) {
      const plan = planBar(items, width, true)
      const kept = items.filter((i) => plan.keys.has(i.key)).map((i) => i.priority)
      const dropped = items.filter((i) => !plan.keys.has(i.key)).map((i) => i.priority)
      if (kept.length && dropped.length) expect(Math.max(...kept)).toBeLessThan(Math.min(...dropped))
    }
  })

  it('keeps chips of equal priority in their order', () => {
    const same = ['a', 'b', 'c', 'd'].map((k) => item(k, 5, '100'))
    const plan = planBar(same, 120, true)
    const kept = same.filter((i) => plan.keys.has(i.key)).map((i) => i.key)
    expect(kept).toEqual(['a', 'b', 'c', 'd'].slice(0, kept.length))
    expect(kept.length).toBeLessThan(4)
  })

  it('shows nothing when not even the more chip fits, and nothing for nothing', () => {
    expect(planBar(items, 10, true)).toMatchObject({ hidden: 0 })
    expect(planBar(items, 10, true).keys.size).toBe(0)
    expect(planBar([], 100, true)).toMatchObject({ hidden: 0, words: false })
  })

  it('counts a viewport under 520 px as compact', () => {
    expect(isCompact(390)).toBe(true)
    expect(isCompact(520)).toBe(false)
  })
})
