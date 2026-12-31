import { beforeEach, describe, expect, it, vi } from 'vitest'
import { f7 } from 'framework7-vue'

import ItemForm from './item-form.vue'
import { getItemSemanticType } from './item-helpers'

vi.mock('@/js/stores/useSemanticsStore', () => ({
  useSemanticsStore: () => ({
    Locations: ['Location', 'Location_Room'],
    Equipment: ['Equipment', 'Equipment_Light'],
    Points: ['Point', 'Point_Switch'],
    Properties: ['Property']
  })
}))

vi.mock('framework7-vue', () => ({
  f7: {
    emit: vi.fn(),
    dialog: {
      create: vi.fn()
    }
  }
}))

beforeEach(() => {
  vi.clearAllMocks()
})

function callMethod(method: string, context: Record<string, unknown>, ...args: unknown[]) {
  return (ItemForm.methods as Record<string, (...methodArgs: unknown[]) => unknown>)[method].call(context, ...args)
}

describe('item-form semantic parent selection', () => {
  it('recognizes Point, Location, and Equipment items', () => {
    expect(getItemSemanticType({ name: 'CeilingSwitch', metadata: { semantics: { value: 'Point_Switch' } } })).toBe('Point')
    expect(getItemSemanticType({ name: 'LivingRoom', metadata: { semantics: { value: 'Location_Room' } } })).toBe('Location')
    expect(getItemSemanticType({ name: 'CeilingLight', metadata: { semantics: { value: 'Equipment_Light' } } })).toBe('Equipment')
  })

  it('offers switching and restores the previous selection on cancel', async () => {
    let cancelCallback: (() => void) | undefined
    let switchCallback: (() => void) | undefined
    const open = vi.fn()
    const create = vi
      .spyOn(f7.dialog, 'create')
      .mockImplementation((options: { buttons: Array<{ text: string; onClick?: () => void }> }) => {
        cancelCallback = options.buttons.find((button) => button.text === 'Cancel')?.onClick
        switchCallback = options.buttons.find((button) => button.text === 'Switch')?.onClick
        return { open } as never
      })

    const context = {
      item: {
        name: 'CeilingSwitch',
        label: 'Ceiling Switch',
        groupNames: ['LivingRoom'],
        metadata: { semantics: { value: 'Point_Switch' } }
      },
      items: [
        { name: 'LivingRoom', label: 'Living Room', metadata: { semantics: { value: 'Location_Room' } } },
        { name: 'CeilingLight', label: 'Ceiling Light', metadata: { semantics: { value: 'Equipment_Light' } } }
      ],
      semanticType: ItemForm.methods.semanticType,
      isSemanticParent: ItemForm.methods.isSemanticParent,
      itemLabel: ItemForm.methods.itemLabel
    }

    await callMethod('updateGroups', context, ['LivingRoom', 'CeilingLight'])
    expect(create).toHaveBeenCalledOnce()
    expect(open).toHaveBeenCalledOnce()

    cancelCallback?.()
    expect(context.item.groupNames).toEqual(['LivingRoom'])

    switchCallback?.()
    expect(context.item.groupNames).toEqual(['CeilingLight'])
    create.mockRestore()
  })

  it('does not fail or open a dialog when no item list is available', async () => {
    const create = vi.spyOn(f7.dialog, 'create')
    const context = {
      item: {
        name: 'CeilingSwitch',
        label: 'Ceiling Switch',
        groupNames: ['LivingRoom'],
        metadata: { semantics: { value: 'Point_Switch' } }
      },
      items: [],
      $oh: {
        api: {
          get: vi.fn().mockResolvedValue([])
        }
      },
      semanticType: ItemForm.methods.semanticType,
      isSemanticParent: ItemForm.methods.isSemanticParent,
      itemLabel: ItemForm.methods.itemLabel
    }

    await callMethod('updateGroups', context, ['LivingRoom', 'CeilingLight'])
    expect(context.$oh.api.get).toHaveBeenCalledWith('/rest/items?staticDataOnly=true&metadata=semantics')
    expect(create).not.toHaveBeenCalled()
  })
})
