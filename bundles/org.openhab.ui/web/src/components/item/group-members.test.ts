import { beforeEach, describe, expect, it, vi } from 'vitest'
import { f7 } from 'framework7-vue'

import GroupMembers from './group-members.vue'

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
    dialog: {
      create: vi.fn(),
      confirm: vi.fn(),
      alert: vi.fn()
    }
  }
}))

vi.mock('@/js/dialog-promises', () => ({
  showToast: vi.fn()
}))

beforeEach(() => {
  vi.clearAllMocks()
})

function callMethod(method: string, context: Record<string, unknown>, ...args: unknown[]) {
  return (GroupMembers.methods as Record<string, (...methodArgs: unknown[]) => unknown>)[method].call(context, ...args)
}

describe('group-members semantic parent selection', () => {
  it('offers changing the semantic parent of a newly picked member', async () => {
    let changeCallback: (() => void) | undefined
    const open = vi.fn()
    const create = vi
      .spyOn(f7.dialog, 'create')
      .mockImplementation((options: { buttons: Array<{ text: string; onClick?: () => void }> }) => {
        changeCallback = options.buttons.find((button) => button.text === 'Change')?.onClick
        return { open } as never
      })

    const context = {
      groupItem: {
        name: 'LivingRoom',
        label: 'Living Room',
        metadata: { semantics: { value: 'Location_Room' } },
        members: []
      },
      pickedMemberNames: ['LivingRoom'],
      semanticParentUpdates: {},
      itemLabel: GroupMembers.methods.itemLabel,
      $oh: {
        api: {
          get: vi.fn().mockResolvedValue([
            {
              name: 'LivingRoom',
              label: 'Living Room',
              metadata: { semantics: { value: 'Location_Room', config: {} } }
            },
            {
              name: 'CeilingLight',
              label: 'Ceiling Light',
              metadata: { semantics: { value: 'Equipment_Light', config: { hasLocation: 'Kitchen' } } }
            },
            {
              name: 'Kitchen',
              label: 'Kitchen',
              metadata: { semantics: { value: 'Location_Room', config: {} } }
            }
          ])
        }
      }
    }

    const updatePromise = callMethod('updatePickedMembers', context, ['LivingRoom', 'CeilingLight'])
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    changeCallback?.()
    await updatePromise

    expect(context.pickedMemberNames).toEqual(['LivingRoom', 'CeilingLight'])
    expect(context.semanticParentUpdates).toEqual({ CeilingLight: 'Kitchen' })
  })

  it('restores the previous selection when parent switching is canceled', async () => {
    let cancelCallback: (() => void) | undefined
    const create = vi
      .spyOn(f7.dialog, 'create')
      .mockImplementation((options: { buttons: Array<{ text: string; onClick?: () => void }> }) => {
        cancelCallback = options.buttons.find((button) => button.text === 'Cancel')?.onClick
        return { open: vi.fn() } as never
      })

    const context = {
      groupItem: {
        name: 'LivingRoom',
        label: 'Living Room',
        metadata: { semantics: { value: 'Location_Room' } },
        members: []
      },
      pickedMemberNames: [],
      semanticParentUpdates: {},
      itemLabel: GroupMembers.methods.itemLabel,
      $oh: {
        api: {
          get: vi.fn().mockResolvedValue([
            {
              name: 'LivingRoom',
              label: 'Living Room',
              metadata: { semantics: { value: 'Location_Room', config: {} } }
            },
            {
              name: 'KitchenLight',
              metadata: { semantics: { value: 'Point_Switch', config: { hasLocation: 'Kitchen' } } }
            },
            {
              name: 'Kitchen',
              metadata: { semantics: { value: 'Location_Room', config: {} } }
            }
          ])
        }
      }
    }

    const updatePromise = callMethod('updatePickedMembers', context, ['KitchenLight'])
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    cancelCallback?.()
    await updatePromise

    expect(context.pickedMemberNames).toEqual([])
  })

  it('removes the member from the old semantic parent group when applied', async () => {
    const confirm = vi.spyOn(f7.dialog, 'confirm').mockImplementation((_text: string, _title: string, onConfirm: () => void) => onConfirm())

    const put = vi.fn().mockResolvedValue(undefined)
    const deleteRequest = vi.fn().mockResolvedValue(undefined)
    const context = {
      groupItem: {
        name: 'LivingRoom',
        members: []
      },
      pickedMemberNames: ['CeilingLight'],
      editableMemberNames: [],
      semanticParentUpdates: { CeilingLight: 'Kitchen' },
      $oh: {
        api: {
          put,
          delete: deleteRequest
        }
      },
      $emit: vi.fn()
    }

    await callMethod('updateMembers', context)

    expect(put).toHaveBeenCalledWith('/rest/items/LivingRoom/members/CeilingLight')
    expect(deleteRequest).toHaveBeenCalledWith('/rest/items/Kitchen/members/CeilingLight')
  })
})
