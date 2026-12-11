import { HOUSE_KINDS } from './house-status'
import { describe, expect, it } from 'vitest'

import {
  inAudience,
  PRESETS,
  chipFromConfig,
  componentFromDefinition,
  defaultDefinition,
  definitionFromComponent,
  priorityOf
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
  it('keeps where the bar shows, what a phone does with the overflowand ', () => {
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
  it('turns a pinned chip of an older bar into a priority ahead of the rest', () => {
    expect(chipFromConfig({ phoneFirst: true }, 0)).toMatchObject({ priority: -1 })
    expect(chipFromConfig({ phoneFirst: true, priority: 5 }, 0)).toMatchObject({ priority: -1 })
    expect('phoneFirst' in chipFromConfig({ phoneFirst: false }, 0)).toBe(false)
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
    expect(chipFromConfig({ audience: 'nobody' }, 0).audience).toBeUndefined()
  })
})
