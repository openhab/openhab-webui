import { describe, expect, it } from 'vitest'

import { isLevel, maybeMistypedLevel, orderChips, parseAttentionRules, pickLevel } from './topbar-attention'
import { parseCondition, readState } from './topbar-eval'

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
  it('skips a comparison whose threshold is no number and a range that does not parse', () => {
    const entries = ['> 100 : red', '<= 5 : Störung', '>= 1 : very high', '10..20 : green', '> abc', '> 5 : alert', '>= 20 °C', '10..20']
    expect(parseAttentionRules(entries).map((r) => r.test)).toEqual([
      parseCondition('> 5'),
      parseCondition('>= 20 °C'),
      parseCondition('10..20')
    ])
  })
  it('keeps the whole text as the value of an equality or contains rule without a level', () => {
    const entries = ['contains Error: Timeout', 'Status: OK', '!= ONLINE : Störung', 'OFFLINE : constructor', 'contains 12:30']
    expect(parseAttentionRules(entries)).toEqual(entries.map((e) => ({ test: parseCondition(e), level: 'attention' })))
    const [rule] = parseAttentionRules(['contains Error: Timeout'])
    expect(pickLevel([rule], readState('Error: Timeout'), none)).toBe('attention')
  })
  it('keeps a != rule whose level may be mistyped, and it matches every state but its whole text as before', () => {
    const rules = parseAttentionRules(['!= ONLINE : Alarm'])
    expect(rules).toEqual([{ test: parseCondition('!= ONLINE : Alarm'), level: 'attention' }])
    expect(pickLevel(rules, readState('ONLINE'), none)).toBe('attention')
    expect(pickLevel(rules, readState('ONLINE : Alarm'), none)).toBe('info')
  })
  it('calls a != rule without a level whose last part is a word a maybe mistyped level', () => {
    expect(['!= ONLINE : Alarm', '!= ONLINE : Störung', '!=ONLINE:red'].every(maybeMistypedLevel)).toBe(true)
    const fine = [
      '!= ONLINE : alert',
      '!= ONLINE',
      '!= 12:30',
      '!= ONLINE : 5x',
      '!= a : very high',
      'Status: OK',
      'contains Error: Timeout'
    ]
    expect(fine.some(maybeMistypedLevel)).toBe(false)
    expect(maybeMistypedLevel('= Status: OK')).toBe(false)
  })
  it('splits off a level after the last colon, with or without spaces', () => {
    expect(parseAttentionRules(['contains Error: Timeout : alert', 'OFFLINE:alert'])).toEqual([
      { test: parseCondition('contains Error: Timeout'), level: 'alert' },
      { test: parseCondition('OFFLINE'), level: 'alert' }
    ])
  })
  it('reads a leading == as a comparison, like color rules do', () => {
    const rules = parseAttentionRules(['== ON : alert'])
    expect(rules).toEqual([{ test: parseCondition('= ON'), level: 'alert' }])
    expect(pickLevel(rules, readState('ON'), none)).toBe('alert')
    expect(pickLevel(rules, readState('OFF'), none)).toBe('info')
  })
  it('compares with = when the expression gives an error or nothing', () => {
    const rules = parseAttentionRules(['= OFFLINE : alert', '= Status: OK'])
    expect(rules.map((r) => r.test)).toEqual(['= OFFLINE', '= Status: OK'])
    expect(pickLevel(rules, readState('OFFLINE'), none)).toBe('alert')
    expect(pickLevel(rules, readState('ONLINE'), none)).toBe('info')
    expect(pickLevel(rules, readState('Status: OK'), () => new Error('parse'))).toBe('attention')
  })
  it('keeps the answer of an expression that gives one', () => {
    const rules = parseAttentionRules(['= 0 : alert', '= true : attention'])
    expect(pickLevel(rules.slice(0, 1), readState('0'), () => 0)).toBe('info')
    expect(pickLevel(rules.slice(1), readState('false'), () => true)).toBe('attention')
  })
  it('does not compare an empty expression with a state that has not arrived', () => {
    expect(pickLevel(parseAttentionRules(['= : alert']), readState(undefined), none)).toBe('info')
  })
  it('knows the three levels only', () => {
    expect(['info', 'attention', 'alert'].every(isLevel)).toBe(true)
    expect(['constructor', '__proto__', 'toString', ''].some(isLevel)).toBe(false)
    expect(parseAttentionRules(['=items.A.state ? 1 : constructor'])).toEqual([
      { test: '=items.A.state ? 1 : constructor', level: 'attention' }
    ])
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
  it('lists the lowest priority numbers first and keeps the order of equal ones', () => {
    const list = [at('x', 9), at('y', 2), at('z', 9), at('w', 1)]
    expect(orderChips(list).map((i) => i.key)).toEqual(['w', 'y', 'x', 'z'])
  })
  it('does not change the list it is given', () => {
    const list = [at('b', 2), at('a', 1)]
    orderChips(list)
    expect(list.map((i) => i.key)).toEqual(['b', 'a'])
  })
})
