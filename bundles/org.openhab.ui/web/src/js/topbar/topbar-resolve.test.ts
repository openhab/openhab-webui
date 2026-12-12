import { describe, expect, it } from 'vitest'

import type { HouseSummary } from './house-status'
import type { TopBarChip } from './topbar-config'
import { namesOf, resolveChip, resolveChips, type ResolveEnv } from './topbar-resolve'

function envOf(states: Record<string, string>, extra: Partial<ResolveEnv> = {}): ResolveEnv {
  return {
    state: (name) => (name in states ? { state: states[name] } : undefined),
    members: (group) => (group === 'Lights' ? ['L1', 'L2', 'L3'] : undefined),
    semantic: null,
    allowed: () => true,
    denied: () => false,
    evaluate: () => undefined,
    text: (key, params) => key + (params ? JSON.stringify(params) : ''),
    ...extra
  }
}

const chip = (c: Partial<TopBarChip>): TopBarChip => ({ id: 'c', kind: 'item', ...c })

describe('item chips', () => {
  it('shows the state, with names and colours from the rules', () => {
    const c = chip({ item: 'Online', valueMap: ['ON=Online', 'OFF=Offline'], colorRules: ['ON : green', 'OFF : red'] })
    const on = resolveChip(c, envOf({ Online: 'ON' }))
    expect(on).toMatchObject({ value: 'Online', color: 'var(--f7-color-green)', hidden: false })
    expect(resolveChip(c, envOf({ Online: 'OFF' }))).toMatchObject({ value: 'Offline', color: 'var(--f7-color-red)' })
  })
  it('colours by threshold and formats the number', () => {
    const c = chip({ item: 'Ping', decimals: 0, colorRules: ['> 200 : red', '> 100 : orange', '>= 0 : green'] })
    expect(resolveChip(c, envOf({ Ping: '150.7 ms' }))).toMatchObject({ value: '151 ms', color: 'var(--f7-color-orange)' })
    expect(resolveChip(c, envOf({ Ping: '12 ms' })).color).toBe('var(--f7-color-green)')
  })
  it('shows a dash for an Item that has no state yet, and stays on the bar', () => {
    expect(resolveChip(chip({ item: 'Ping' }), envOf({}))).toMatchObject({ value: '–', hidden: false })
  })
  it('uses the label for the screen reader', () => {
    expect(resolveChip(chip({ item: 'Ping', label: 'Ping' }), envOf({ Ping: '5' })).aria).toBe('Ping: 5')
  })
})

describe('visibility', () => {
  it('hides on zero or unknown when asked to', () => {
    const zero = chip({ item: 'X', showWhen: 'nonzero' })
    expect(resolveChip(zero, envOf({ X: '0' })).hidden).toBe(true)
    expect(resolveChip(zero, envOf({ X: '3' })).hidden).toBe(false)
    expect(resolveChip(zero, envOf({})).hidden).toBe(true)
    const known = chip({ item: 'X', showWhen: 'known' })
    expect(resolveChip(known, envOf({ X: 'NULL' })).hidden).toBe(true)
    expect(resolveChip(known, envOf({ X: '0' })).hidden).toBe(false)
  })
  it('follows an expression, and a broken one does not hide the chip', () => {
    const c = chip({ item: 'X', showWhen: 'expression', showExpression: '=items.X.state != "ON"' })
    expect(resolveChip(c, envOf({ X: 'ON' }, { evaluate: () => false })).hidden).toBe(true)
    expect(resolveChip(c, envOf({ X: 'OFF' }, { evaluate: () => true })).hidden).toBe(false)
    expect(resolveChip(c, envOf({}, { evaluate: () => new Error('x') })).hidden).toBe(false)
  })
  it('drops hidden chips from the list', () => {
    const chips = [chip({ id: 'a', item: 'A', showWhen: 'nonzero' }), chip({ id: 'b', item: 'B' })]
    expect(resolveChips(chips, envOf({ A: '0', B: '1' })).map((c) => c.id)).toEqual(['b'])
  })
})

describe('who may see what', () => {
  it('hides a chip from a viewer outside its audience', () => {
    const c = chip({ item: 'Ping', audience: 'admins' })
    expect(resolveChip(c, envOf({ Ping: '5' }, { allowed: (a) => a !== 'admins' })).hidden).toBe(true)
    expect(resolveChip(c, envOf({ Ping: '5' })).hidden).toBe(false)
  })
  it('hides a chip whose Item the server refused, an expression if it reads any such Item', () => {
    const denied = (n: string) => n === 'Secret'
    expect(resolveChip(chip({ item: 'Secret' }), envOf({}, { denied })).hidden).toBe(true)
    expect(resolveChip(chip({ item: 'Open' }), envOf({ Open: '1' }, { denied })).hidden).toBe(false)
    expect(resolveChip(chip({ kind: 'group', group: 'Secret' }), envOf({}, { denied })).hidden).toBe(true)
    expect(
      resolveChip(chip({ kind: 'expression', expression: '=items.Open.state + items.Secret.state' }), envOf({}, { denied })).hidden
    ).toBe(true)
  })
})

describe('group chips', () => {
  it('counts the members that are on', () => {
    const c = chip({ kind: 'group', group: 'Lights' })
    expect(resolveChip(c, envOf({ L1: 'ON', L2: 'OFF', L3: 'ON' })).value).toBe('2')
  })
  it('combines numbers of the members that match', () => {
    const c = chip({ kind: 'group', group: 'Lights', aggregate: 'avg', when: '> 10', decimals: 1 })
    expect(resolveChip(c, envOf({ L1: '10 W', L2: '20 W', L3: '40 W' })).value).toBe('30.0 W')
  })
  it('waits for the members', () => {
    expect(resolveChip(chip({ kind: 'group', group: 'Other' }), envOf({})).value).toBe('–')
  })
})

describe('expression chips', () => {
  it('shows what the expression gives', () => {
    const c = chip({ kind: 'expression', expression: '=1' })
    expect(resolveChip(c, envOf({}, { evaluate: () => 42 })).value).toBe('42')
    expect(resolveChip(c, envOf({}, { evaluate: () => '12 Mbit/s' })).value).toBe('12 Mbit/s')
  })
  it('colours by the number it gives', () => {
    const c = chip({ kind: 'expression', expression: '=1', colorRules: ['> 100 : orange'] })
    expect(resolveChip(c, envOf({}, { evaluate: () => 150 })).color).toBe('var(--f7-color-orange)')
    expect(resolveChip(c, envOf({}, { evaluate: () => '150 ms' })).color).toBe('var(--f7-color-orange)')
  })
  it('marks an error and says what it was', () => {
    const r = resolveChip(chip({ label: 'Net', kind: 'expression', expression: '=x' }), envOf({}, { evaluate: () => new Error('boom') }))
    expect(r).toMatchObject({ value: '!', error: 'boom', aria: 'Net: boom' })
  })
})

describe('semantic chips', () => {
  const summary = (lights: number, temperature: number | null): HouseSummary =>
    ({
      entries: {} as never,
      active: { lights: new Array(lights).fill({}), temperature: [], windows: [] } as never,
      temperature,
      humidity: null
    }) as HouseSummary

  it('counts, hides at zero and keeps the default colour and priority', () => {
    const c = chip({ kind: 'semantic', preset: 'lights' })
    expect(resolveChip(c, envOf({}, { semantic: summary(3, null) }))).toMatchObject({
      value: '3',
      hidden: false,
      color: 'var(--f7-color-yellow)',
      priority: 10
    })
    expect(resolveChip(c, envOf({}, { semantic: summary(0, null) })).hidden).toBe(true)
  })
  it('shows the average temperature with its degree sign', () => {
    const c = chip({ kind: 'semantic', preset: 'temperature' })
    expect(resolveChip(c, envOf({}, { semantic: summary(0, 21.14) })).value).toBe('21.1°')
    expect(resolveChip(c, envOf({}, { semantic: summary(0, null) })).hidden).toBe(true)
  })
  it('lets the user override what the preset decides', () => {
    const c = chip({ kind: 'semantic', preset: 'lights', priority: 99, colorRules: ['> 2 : red'], showWhen: 'always', label: 'Lamps' })
    expect(resolveChip(c, envOf({}, { semantic: summary(0, null) })).hidden).toBe(false)
    expect(resolveChip(c, envOf({}, { semantic: summary(3, null) }))).toMatchObject({
      color: 'var(--f7-color-red)',
      priority: 99,
      aria: 'Lamps: 3 topbar.kind.lights.word'
    })
  })
})

describe('namesOf', () => {
  const env = envOf({})
  it('names only the Items a chip needs', () => {
    const semanticNames = (kind: string) => (kind === 'lights' ? ['a', 'b'] : [])
    expect(namesOf(chip({ item: 'X' }), env, semanticNames)).toEqual(['X'])
    expect(namesOf(chip({ kind: 'semantic', preset: 'lights' }), env, semanticNames)).toEqual(['a', 'b'])
    expect(namesOf(chip({ kind: 'group', group: 'Lights' }), env, semanticNames)).toEqual(['L1', 'L2', 'L3'])
    expect(namesOf(chip({ kind: 'group', group: 'Unknown' }), env, semanticNames)).toEqual([])
    expect(namesOf(chip({ kind: 'expression', expression: '=items.A.state + items.B.state' }), env, semanticNames)).toEqual(['A', 'B'])
  })
  it('adds the Items of an attention expression', () => {
    const c = chip({ item: 'X', attention: ['=items.Armed.state == "ON" : alert', '> 5'] })
    expect(namesOf(c, env, () => [])).toEqual(['X', 'Armed'])
  })
  it('adds the Items of a show-when expression', () => {
    const c = chip({ item: 'X', showWhen: 'expression', showExpression: '=items.Y.state == "ON"' })
    expect(namesOf(c, env, () => [])).toEqual(['X', 'Y'])
  })
})

describe('attention', () => {
  const states = { Window: 'OPEN', Armed: 'ON', Ping: '250 ms', Online: 'OFF' }
  const evaluate = (_chip: TopBarChip, text: string) => (text.includes('Armed') ? states.Armed === 'ON' : undefined)

  it('stays calm without rules and takes the level of the first rule that matches', () => {
    expect(resolveChip(chip({ item: 'Window' }), envOf(states)).level).toBe('info')
    const c = chip({ item: 'Ping', attention: ['> 200 : alert', '> 100'] })
    expect(resolveChip(c, envOf(states)).level).toBe('alert')
    expect(resolveChip(c, envOf({ Ping: '150 ms' })).level).toBe('attention')
    expect(resolveChip(c, envOf({ Ping: '20 ms' })).level).toBe('info')
  })
  it('reads an expression rule, so that an open window is an alert while the alarm is armed', () => {
    const c = chip({ item: 'Window', attention: ['=items.Armed.state == "ON" : alert', 'OPEN : attention'] })
    expect(resolveChip(c, envOf(states, { evaluate })).level).toBe('alert')
    expect(resolveChip(c, envOf({ Window: 'OPEN' }, { evaluate: () => false })).level).toBe('attention')
    expect(resolveChip(c, envOf({ Window: 'CLOSED' }, { evaluate: () => false })).level).toBe('info')
  })
  it('paints the chip and says so to the screen reader', () => {
    const r = resolveChip(chip({ item: 'Online', label: 'Internet', attention: ['OFF : alert'] }), envOf(states))
    expect(r.color).toBe('var(--f7-color-red)')
    expect(r.aria).toBe('Internet: OFF, topbar.level.alert')
  })
  it('keeps a chip that needs attention on the bar however its show rule reads', () => {
    const c = chip({ item: 'Ping', showWhen: 'nonzero', attention: ['> 200'] })
    expect(resolveChip(c, envOf({ Ping: '0 ms' })).hidden).toBe(true)
    expect(resolveChip(c, envOf(states)).hidden).toBe(false)
  })
  it('gives the counts of a house their own level until the chip sets rules', () => {
    const semantic = (n: number, kind: 'windows' | 'lights' | 'alarms') =>
      envOf({}, { semantic: { active: { [kind]: Array.from({ length: n }) }, entries: {} } as unknown as HouseSummary })
    expect(resolveChip(chip({ kind: 'semantic', preset: 'windows' }), semantic(2, 'windows')).level).toBe('attention')
    expect(resolveChip(chip({ kind: 'semantic', preset: 'alarms' }), semantic(1, 'alarms')).level).toBe('alert')
    expect(resolveChip(chip({ kind: 'semantic', preset: 'lights' }), semantic(3, 'lights')).level).toBe('info')
    expect(resolveChip(chip({ kind: 'semantic', preset: 'windows' }), semantic(0, 'windows')).level).toBe('info')
    expect(resolveChip(chip({ kind: 'semantic', preset: 'windows', attention: ['* : info'] }), semantic(2, 'windows')).level).toBe('info')
  })
})
