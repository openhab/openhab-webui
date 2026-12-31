import { describe, expect, it, vi } from 'vitest'

vi.mock('@/js/stores/useSemanticsStore', () => ({
  useSemanticsStore: () => ({
    Locations: ['Location', 'Location_Room', 'Location_Kitchen', 'Location_Indoor_Room_Bedroom'],
    Equipment: ['Equipment', 'Equipment_Light'],
    Points: ['Point', 'Point_Status', 'Point_Switch'],
    Properties: ['Property', 'Property_Temperature']
  })
}))

import {
  getItemSemanticType,
  getSemanticParentName,
  getSemanticParentSelection,
  isSemanticParent,
  itemLabel,
  matchesSemanticFilter
} from './item-helpers'

describe('item semantic helpers', () => {
  it('recognizes semantic metadata', () => {
    expect(getItemSemanticType({ name: 'LivingRoom', metadata: { semantics: { value: 'Location_Room' } } })).toBe('Location')
    expect(getItemSemanticType({ name: 'CeilingLight', metadata: { semantics: { value: 'Equipment_Light' } } })).toBe('Equipment')
    expect(getItemSemanticType({ name: 'CeilingSwitch', metadata: { semantics: { value: 'Point_Switch' } } })).toBe('Point')
  })

  it('does not infer semantics from tags or made-up metadata values', () => {
    expect(getItemSemanticType({ name: 'Bedroom', tags: ['Location_Indoor_Room_Bedroom'] })).toBeNull()
    expect(getItemSemanticType({ name: 'MadeUp', metadata: { semantics: { value: 'LocationItem' } } })).toBeNull()
  })

  it('finds semantic parents and formats item labels', () => {
    expect(
      getSemanticParentName({
        name: 'LivingRoom',
        metadata: { semantics: { config: { hasLocation: 'LivingRoom' } } }
      })
    ).toBe('LivingRoom')
    expect(isSemanticParent({ name: 'LivingRoom', metadata: { semantics: { value: 'Location_Room' } } })).toBe(true)
    expect(itemLabel({ name: 'CeilingLight', label: 'Ceiling Light' })).toBe('Ceiling Light (CeilingLight)')
  })

  it('matches semantic class and exact semantic tag filters', () => {
    const location = { name: 'LivingRoom', metadata: { semantics: { value: 'Location_Room' } } }
    const point = {
      name: 'Temperature',
      metadata: { semantics: { value: 'Point_Status', config: { relatesTo: 'Property_Temperature' } } }
    }

    expect(matchesSemanticFilter(location, 'Location')).toBe(true)
    expect(matchesSemanticFilter(location, 'Location_Room')).toBe(true)
    expect(matchesSemanticFilter(point, 'Property')).toBe(true)
    expect(matchesSemanticFilter(point, 'Property_Temperature')).toBe(true)
  })

  it('selects existing and proposed semantic parents', () => {
    const availableItems = [
      { name: 'LivingRoom', metadata: { semantics: { value: 'Location_Room' } } },
      { name: 'Kitchen', metadata: { semantics: { value: 'Location_Kitchen' } } }
    ]

    const selection = getSemanticParentSelection(['LivingRoom'], ['LivingRoom', 'Kitchen'], availableItems)

    expect(selection.existingParent?.name).toBe('LivingRoom')
    expect(selection.newParent?.name).toBe('Kitchen')
  })
})
