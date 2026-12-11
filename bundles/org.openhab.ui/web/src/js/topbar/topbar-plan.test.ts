import { describe, expect, it } from 'vitest'

import { orderChips } from './topbar-attention'
import { isCompact, isPhone, isTextual, planBar, PHONE_BELOW_PX, type BarItem } from './topbar-plan'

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

describe('planBar with measured widths', () => {
  const four = ['a', 'b', 'c', 'd'].map((k, i) => item(k, i + 1, '12'))

  it('fits as many chips as the real widths allow', () => {
    // the estimate is about 45 px a chip on a phone, the real chips are 30 px
    const estimated = planBar(four, 150, true)
    const real = planBar(four, 150, true, { a: 30, b: 30, c: 30, d: 30 })
    expect(estimated.hidden).toBeGreaterThan(0)
    expect(real).toMatchObject({ hidden: 0 })
    expect(real.keys.size).toBe(4)
  })

  it('counts the gaps and the more chip against the width', () => {
    const plan = planBar(four, 100, true, { a: 30, b: 30, c: 30, d: 30 })
    expect(plan.hidden).toBeGreaterThan(0)
    const kept = plan.keys.size
    expect(kept * 30 + (kept - 1) * 4 + 4 + 28).toBeLessThanOrEqual(100)
  })

  it('estimates a chip that was not measured', () => {
    expect(planBar(four, 2000, true, { a: 30 }).keys.size).toBe(4)
  })
})

describe('the order on a phone', () => {
  it('lists the lowest priority numbers first and keeps the order of equal ones', () => {
    const list = [item('x', 9), item('y', 2), item('z', 9), item('w', 1)]
    expect(orderChips(list).map((i) => i.key)).toEqual(['w', 'y', 'x', 'z'])
  })

  it('puts alerts before attention before the calm chips, then by priority', () => {
    const list = [
      item('x', 1),
      { ...item('y', 20), level: 'attention' as const },
      { ...item('z', 30), level: 'alert' as const },
      item('w', 2)
    ]
    expect(orderChips(list).map((i) => i.key)).toEqual(['z', 'y', 'x', 'w'])
  })

  it('does not change the list it is given', () => {
    const list = [item('b', 2), item('a', 1)]
    orderChips(list)
    expect(list.map((i) => i.key)).toEqual(['b', 'a'])
  })

  it('keeps a chip that needs attention when the +N layout has to drop chips', () => {
    const list = [item('a', 1, '100'), item('b', 2, '100'), { ...item('c', 30, '100'), level: 'attention' as const }]
    const plan = planBar(list, 90, true)
    expect(plan.keys.has('c')).toBe(true)
    expect(plan.keys.has('b')).toBe(false)
  })

  it('keeps every chip that needs attention even when they do not all fit', () => {
    const list = ['a', 'b', 'c'].map((k) => ({ ...item(k, 5, '100'), level: 'alert' as const }))
    expect(planBar(list, 40, true).keys.size).toBe(3)
  })
})

describe('phone and text values', () => {
  it('is a phone under 768 px', () => {
    expect(PHONE_BELOW_PX).toBe(768)
    expect(isPhone(767)).toBe(true)
    expect(isPhone(768)).toBe(false)
  })

  it('leaves a value without a digit to the icon', () => {
    expect(isTextual('Online')).toBe(true)
    expect(isTextual('Offline')).toBe(true)
    expect(isTextual('21.1°')).toBe(false)
    expect(isTextual('2.4 kW')).toBe(false)
    expect(isTextual('')).toBe(false)
  })
})
