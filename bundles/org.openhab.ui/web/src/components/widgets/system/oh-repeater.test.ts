import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, type Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OhRepeater from './oh-repeater.vue'

enableAutoUnmount(afterEach)

const { getItems, getItemByName } = vi.hoisted(() => ({ getItems: vi.fn(), getItemByName: vi.fn() }))

vi.mock('@/api', () => ({ getItems, getItemByName }))

vi.mock('@/components/widgets/useWidgetContext', () => ({
  useWidgetContext: (context: Ref<{ config: Record<string, unknown> }>) => ({
    config: computed(() => context.value.config),
    childContext: () => ({}),
    evaluateExpression: vi.fn(),
    defaultSlots: computed(() => [{}])
  })
}))

const items = () => [
  { name: 'Temp', metadata: { semantics: { value: 'Point_Measurement' }, widgetOrder: { value: '1' } } },
  { name: 'Switch', metadata: { semantics: { value: 'Point_Switch' }, widgetOrder: { value: '0' } } },
  { name: 'Room', metadata: { semantics: { value: 'Location_Indoor_Room' }, widgetOrder: { value: '5' } } }
]

async function renderedItems(config: Record<string, unknown>) {
  const wrapper = mount(OhRepeater, {
    props: { context: { config: { for: 'item', ...config } } as any },
    global: {
      stubs: { 'generic-widget-component': { props: ['context'], template: '<i>{{ context.loop.item.name }}</i>' } }
    }
  })
  await flushPromises()
  return wrapper.findAll('i').map((i) => i.text())
}

describe('oh-repeater Item sources', () => {
  beforeEach(() => {
    getItems.mockReset().mockResolvedValueOnce(items()).mockResolvedValueOnce(items())
    getItemByName.mockReset().mockResolvedValueOnce({ members: items() }).mockResolvedValueOnce({ members: items() })
  })

  it.each([
    ['itemsWithTags', { itemTags: 'Tag' }, getItems],
    ['itemsInGroup', { groupItem: 'Group' }, getItemByName]
  ])('sorts %s with Locations first and always fetches the metadata required for sorting', async (sourceType, config, api) => {
    expect(await renderedItems({ sourceType, ...config })).toEqual(['Room', 'Switch', 'Temp'])
    expect(api).toHaveBeenLastCalledWith(expect.objectContaining({ metadata: 'semantics,widgetOrder' }))

    expect(await renderedItems({ sourceType, ...config, fetchMetadata: 'listWidget' })).toEqual(['Room', 'Switch', 'Temp'])
    expect(api).toHaveBeenLastCalledWith(expect.objectContaining({ metadata: 'semantics,widgetOrder,listWidget' }))
  })
})
