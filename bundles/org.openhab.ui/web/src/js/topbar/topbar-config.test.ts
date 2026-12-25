import { HOUSE_KINDS } from './house-status'
import { describe, expect, it } from 'vitest'

import {
  inAudience,
  PRESETS,
  chipFromConfig,
  clearOtherSources,
  componentFromDefinition,
  defaultDefinition,
  definitionForSave,
  definitionFromComponent,
  priorityOf,
  unusableEntries
} from './topbar-config'

describe('chipFromConfig', () => {
  it('defaults to an Item chip with an id', () => {
    expect(chipFromConfig({}, 3)).toMatchObject({ id: 'chip-3', kind: 'item' })
    expect(chipFromConfig({ kind: 'nonsense' }, 0).kind).toBe('item')
  })
  it('reads numbers written as text', () => {
    const chip = chipFromConfig(
      { id: 'a', kind: 'item', decimals: '1', priority: '4', colorRules: ['> 1 : red', '< 0 : blue'], valueMap: ['ON=Yes'] },
      0
    )
    expect(chip.decimals).toBe(1)
    expect(chip.priority).toBe(4)
    expect(chip.colorRules).toEqual(['> 1 : red', '< 0 : blue'])
    expect(chip.valueMap).toEqual(['ON=Yes'])
  })
  it('drops what is not a number or an empty list, and a preset that does not exist', () => {
    const chip = chipFromConfig({ kind: 'semantic', preset: 'nope', decimals: 'x', priority: '', colorRules: [] }, 0)
    expect('decimals' in chip).toBe(false)
    expect('priority' in chip).toBe(false)
    expect('colorRules' in chip).toBe(false)
    expect('preset' in chip).toBe(false)
  })
  it('keeps a way to combine and a show rule it does not know as they were typed', () => {
    const chip = chipFromConfig({ kind: 'group', group: 'G', aggregate: 'median', showWhen: 'sometimes' }, 0)
    expect(chip).toMatchObject({ aggregate: 'median', showWhen: 'sometimes' })
    expect(chipFromConfig({ kind: 'group', aggregate: 'avg', showWhen: 'known' }, 0)).toMatchObject({ aggregate: 'avg', showWhen: 'known' })
    expect('aggregate' in chipFromConfig({ kind: 'group', aggregate: ['sum'] }, 0)).toBe(false)
  })
  it('takes an empty or blank way to combine or show rule as not set', () => {
    for (const blank of ['', '  ']) {
      const chip = chipFromConfig({ kind: 'group', group: 'G', aggregate: blank, showWhen: blank }, 0)
      expect(chip).not.toHaveProperty('aggregate')
      expect(chip).not.toHaveProperty('showWhen')
      expect(unusableEntries(chip).unused).toEqual([])
    }
  })
  it('reads average as avg', () => {
    expect(chipFromConfig({ kind: 'group', group: 'G', aggregate: 'average' }, 0).aggregate).toBe('avg')
  })
  it('ignores a text field of the wrong type and keeps the rest', () => {
    const chip = chipFromConfig(
      { kind: 'group', group: 'G', when: 20, expression: true, label: { a: 1 }, item: ['x'], unit: ' ', priority: 2 },
      0
    )
    expect(chip).toMatchObject({ group: 'G', when: '20', expression: 'true', unit: ' ', priority: 2 })
    expect('label' in chip).toBe(false)
    expect('item' in chip).toBe(false)
  })
  it('reads a single text as a list of one', () => {
    expect(chipFromConfig({ colorRules: '> 1 : red', valueMap: { ON: 'Online' } }, 0)).toMatchObject({ colorRules: ['> 1 : red'] })
    expect('valueMap' in chipFromConfig({ valueMap: { ON: 'Online' } }, 0)).toBe(false)
  })
  it('keeps the action config of a widget', () => {
    expect(chipFromConfig({ action: 'navigate', actionPage: 'page:x' }, 0)).toMatchObject({ action: 'navigate', actionPage: 'page:x' })
  })
})

describe('the stored component', () => {
  it('survives a round trip and leaves empty values out', () => {
    const definition = { chips: [chipFromConfig({ id: 'x', kind: 'item', item: 'Ping', label: '', colorRules: ['> 1 : red'] }, 0)] }
    const component = componentFromDefinition(definition)
    expect(component.uid).toBe('topbar')
    expect(component.slots?.chips[0].component).toBe('TopBarChip')
    expect(component.slots?.chips[0].config).toEqual({ id: 'x', kind: 'item', item: 'Ping', colorRules: ['> 1 : red'] })
    expect(definitionFromComponent(component)?.chips[0]).toEqual({ id: 'x', kind: 'item', item: 'Ping', colorRules: ['> 1 : red'] })
  })
  it('keeps where the bar shows, what a phone does with the overflow and the attention rules', () => {
    const definition = {
      showOn: 'home' as const,
      phoneOverflow: 'more' as const,
      chips: [chipFromConfig({ id: 'x', kind: 'item', item: 'Ping', attention: ['> 100 : alert'] }, 0)]
    }
    const component = componentFromDefinition(definition)
    expect(component.config).toEqual({ showOn: 'home', phoneOverflow: 'more' })
    expect(definitionFromComponent(component)).toEqual(definition)
  })
  it('stores nothing for the defaults and ignores values it does not know', () => {
    expect(componentFromDefinition({ showOn: 'all', phoneOverflow: 'scroll', chips: [] }).config).toEqual({})
    const read = definitionFromComponent({ config: { showOn: 'nowhere', phoneOverflow: 'x' }, slots: { chips: [] } })
    expect(read).toEqual({ chips: [] })
  })
  it('gives a repeated id of a stored bar a new one and keeps the first', () => {
    const chip = (id?: string) => ({ component: 'TopBarChip', config: { ...(id ? { id } : {}), kind: 'item', item: 'A' } })
    const chips = definitionFromComponent({ slots: { chips: [chip(), chip('chip-0'), chip('a'), chip('a')] } })!.chips
    expect(chips[0].id).toBe('chip-0')
    expect(chips[1].id).not.toBe('chip-0')
    expect(chips[2].id).toBe('a')
    expect(chips[3].id).not.toBe('a')
    expect(new Set(chips.map((c) => c.id)).size).toBe(4)
  })
  it('has no definition when the component has no chips slot', () => {
    expect(definitionFromComponent({ slots: {} })).toBeNull()
    expect(definitionFromComponent(null)).toBeNull()
  })
})

describe('presets and priorities', () => {
  it('starts with the counts of the house', () => {
    const chips = defaultDefinition().chips
    expect(chips.map((c) => c.preset)).toEqual(HOUSE_KINDS.map((k) => k.id))
    expect(chips.every((c) => c.kind === 'semantic')).toBe(true)
  })
  it('gives a bar that has the house chips twice unique ids once read again', () => {
    const house = PRESETS.find((p) => p.id === 'house')!
    const stored = componentFromDefinition({ chips: [...defaultDefinition().chips, ...house.chips()] })
    const ids = definitionFromComponent(stored)!.chips.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('gives every network chip its own id', () => {
    const chips = PRESETS.find((p) => p.id === 'network')!.chips()
    expect(new Set(chips.map((c) => c.id)).size).toBe(chips.length)
  })
  it('puts alarms before lights before readings, and an explicit priority over all', () => {
    const p = (preset: string) => priorityOf({ id: 'x', kind: 'semantic', preset: preset as never })
    expect(p('alarms')).toBeLessThan(p('lights'))
    expect(p('lights')).toBeLessThan(p('temperature'))
    expect(priorityOf({ id: 'x', kind: 'semantic', preset: 'alarms', priority: 99 })).toBe(99)
  })
})

describe('audiences', () => {
  const anonymous = { loggedIn: false, admin: false }
  const user = { loggedIn: true, admin: false }
  const admin = { loggedIn: true, admin: true }
  it('lets everyone, users or administrators in', () => {
    expect(inAudience('all', anonymous)).toBe(true)
    expect(inAudience(undefined, anonymous)).toBe(true)
    expect(inAudience('users', anonymous)).toBe(false)
    expect(inAudience('users', user)).toBe(true)
    expect(inAudience('admins', user)).toBe(false)
    expect(inAudience('admins', admin)).toBe(true)
  })
  it('keeps the audience of the bar and drops a bad one', () => {
    const component = componentFromDefinition({ chips: [], showTo: 'admins' })
    expect(definitionFromComponent(component)?.showTo).toBe('admins')
    expect(definitionFromComponent({ slots: { chips: [] }, config: { showTo: 'nobody' } })?.showTo).toBeUndefined()
  })
  it('keeps a bad audience of a chip as typed and reports it', () => {
    expect(chipFromConfig({ audience: 'nobody' }, 0).audience).toBe('nobody')
    expect(chipFromConfig({ audience: true }, 0).audience).toBeUndefined()
    expect(unusableEntries({ id: 'a', kind: 'item', item: 'X', audience: 'nobody' as never }).unused).toEqual(['audience: nobody'])
    expect(unusableEntries({ id: 'a', kind: 'item', item: 'X', audience: 'admins' }).unused).toEqual([])
  })
  it('lets nobody in when the bar is off for the site', () => {
    expect(inAudience('none', anonymous)).toBe(false)
    expect(inAudience('none', user)).toBe(false)
    expect(inAudience('none', admin)).toBe(false)
  })
  it('stores a bar that is off and reads it back, also through the bar to save', () => {
    const component = componentFromDefinition(definitionForSave({ chips: [{ id: 'a', kind: 'item', item: 'X' }], showTo: 'none' }))
    expect(component.config).toEqual({ showTo: 'none' })
    expect(definitionFromComponent(component)).toEqual({ chips: [{ id: 'a', kind: 'item', item: 'X' }], showTo: 'none' })
    expect(definitionFromComponent({ slots: { chips: [] } })?.showTo).toBeUndefined()
  })
  it('keeps nobody for the bar only, and reports it on a chip', () => {
    const chip = chipFromConfig({ kind: 'item', item: 'X', audience: 'none' }, 0)
    expect(unusableEntries(chip).unused).toEqual(['audience: none'])
    expect(componentFromDefinition({ chips: [chip] }).slots?.chips[0].config).toMatchObject({ audience: 'none' })
  })
})

describe('changing the kind of a chip', () => {
  it('drops the source fields of the old kind and keeps the rest', () => {
    const chip = {
      id: 'a',
      kind: 'group',
      item: 'Old',
      preset: 'lights',
      group: 'Lights',
      aggregate: 'avg',
      when: '> 1',
      expression: '=1',
      label: 'L'
    } as never
    clearOtherSources(chip)
    expect(chip).toEqual({ id: 'a', kind: 'group', group: 'Lights', aggregate: 'avg', when: '> 1', label: 'L' })
  })
  it('leaves a chip that has only its own source as it is', () => {
    const chip = { id: 'a', kind: 'expression', expression: '=1' } as never
    clearOtherSources(chip)
    expect(chip).toEqual({ id: 'a', kind: 'expression', expression: '=1' })
  })
})

describe('the bar to store', () => {
  it('keeps the other kinds of a chip until then and drops them in the stored bar', () => {
    const chip = { id: 'a', kind: 'group', group: 'Lights', item: 'Old', preset: 'lights', expression: '=1', label: 'L' } as never
    const draft = { showOn: 'home' as const, chips: [chip] }
    const stored = definitionForSave(draft)
    expect(stored).toMatchObject({ showOn: 'home', chips: [{ id: 'a', kind: 'group', group: 'Lights', label: 'L' }] })
    expect(stored.chips[0]).not.toHaveProperty('item')
    expect(stored.chips[0]).not.toHaveProperty('preset')
    expect(stored.chips[0]).not.toHaveProperty('expression')
    expect(draft.chips[0]).toMatchObject({ item: 'Old', preset: 'lights', expression: '=1' })
  })
  it('keeps a way to combine it does not know until the user changes it', () => {
    const chip = { id: 'a', kind: 'group', group: 'Lights', aggregate: 'median' } as never
    expect(definitionForSave({ chips: [chip] }).chips[0]).toMatchObject({ aggregate: 'median' })
  })
})

describe('entries the bar cannot use', () => {
  it('lists a way to combine and a show rule it does not know, for a Group chip only', () => {
    const group = { id: 'a', kind: 'group', group: 'G', aggregate: 'median', showWhen: 'sometimes' } as never
    expect(unusableEntries(group).unused).toEqual(['aggregate: median', 'showWhen: sometimes'])
    expect(unusableEntries({ id: 'a', kind: 'item', aggregate: 'median' } as never).unused).toEqual([])
    expect(unusableEntries({ id: 'a', kind: 'group', aggregate: 'avg', showWhen: 'known' }).unused).toEqual([])
  })
  it('lists a color that is no framework color or CSS color, a level that does not exist and a state name without a name', () => {
    const chip = {
      id: 'a',
      kind: 'item',
      colorRules: ['> 1 : red', '* : white', 'no colon', '> 5 : #ff8800'],
      attention: ['> 1 : alert', '> 5 : red'],
      valueMap: ['ON=Online', 'OFF']
    } as never
    expect(unusableEntries(chip)).toEqual({ unused: ['* : white', 'no colon', '> 5 : red', 'OFF'], mistyped: [] })
  })
  it('lists nothing for a chip without rules', () => {
    expect(unusableEntries({ id: 'a', kind: 'item' })).toEqual({ unused: [], mistyped: [] })
  })
  it('reports a != rule that may hold a mistyped level apart, as it is still used', () => {
    const chip = { id: 'a', kind: 'item', attention: ['!= ONLINE : Alarm', '!= ONLINE : alert', 'Status: OK', '> 5 : red'] } as never
    expect(unusableEntries(chip)).toEqual({ unused: ['> 5 : red'], mistyped: ['!= ONLINE : Alarm'] })
  })
})
