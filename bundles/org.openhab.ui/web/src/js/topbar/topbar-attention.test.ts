import { describe, expect, it } from 'vitest'

import { orderChips, parseAttentionRules, pickLevel } from './topbar-attention'
import { readState } from './topbar-eval'

const none = () => undefined

describe('attention rules', () => {
  it('reads a condition with a level, and defaults to attention', () => {
    const rules = parseAttentionRules(['> 100 : alert', 'OFFLINE', '* : info', ''])
    expect(rules.map((r) => r.level)).toEqual(['alert', 'attention', 'info'])
  })
  it('keeps the colons of an expression', () => {
    const [rule] = parseAttentionRules(['=items.A.state == "ON" ? true : false : alert'])
    expect(rule).toEqual({ test: '=items.A.state == "ON" ? true : false', level: 'alert' })
  })
  it('picks the first rule that matches, else info', () => {
    const rules = parseAttentionRules(['> 200 : alert', '> 100'])
    expect(pickLevel(rules, readState('250 ms'), none)).toBe('alert')
    expect(pickLevel(rules, readState('150 ms'), none)).toBe('attention')
    expect(pickLevel(rules, readState('50 ms'), none)).toBe('info')
    expect(pickLevel([], readState('250 ms'), none)).toBe('info')
  })
  it('asks the expression, and treats an error or "false" as no match', () => {
    const rules = parseAttentionRules(['=items.A.state : alert'])
    expect(pickLevel(rules, readState('x'), () => true)).toBe('alert')
    expect(pickLevel(rules, readState('x'), () => 'false')).toBe('info')
    expect(pickLevel(rules, readState('x'), () => new Error('no'))).toBe('info')
  })
})

describe('the order of chips', () => {
  const at = (key: string, priority: number, level?: 'attention' | 'alert') => ({ key, priority, level })
  it('puts alerts, then attention, then calm chips by priority and setup order', () => {
    const list = [at('a', 1), at('b', 9, 'attention'), at('c', 5, 'alert'), at('d', 1), at('e', 2, 'attention')]
    expect(orderChips(list).map((i) => i.key)).toEqual(['c', 'e', 'b', 'a', 'd'])
  })
})
