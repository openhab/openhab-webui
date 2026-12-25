import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const { getItemByName } = vi.hoisted(() => ({ getItemByName: vi.fn() }))

vi.mock('@/api', () => ({ getItemByName }))
vi.mock('@/js/stores/useStatesStore', () => ({ useStatesStore: () => ({ trackedItems: {} }) }))
vi.mock('@/components/widgets/standard/list/default-list-item', () => ({
  default: (item: { name: string }) => ({ component: 'oh-list-item', config: { item: item.name } })
}))

import { barSheet } from '@/js/topbar/topbar-live'
import TopBarSheet from './top-bar-sheet.vue'

const GenericWidgetComponent = {
  name: 'generic-widget-component',
  props: ['context'],
  template: '<div class="list">{{ context.component.slots.default.map((s) => s.config.item).join(",") }}</div>'
}

const F7Sheet = { name: 'F7SheetStub', template: '<div><slot /></div>', emits: ['sheet:closed'] }
const F7List = { template: '<ul><slot /></ul>' }
const F7ListItem = { template: `<li><a class="item-link" @click="$emit('click', $event)"><slot name="media" /></a></li>`, emits: ['click'] }

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

function sheet() {
  return mount(TopBarSheet, {
    global: {
      stubs: {
        'f7-sheet': F7Sheet,
        'f7-link': true,
        'f7-list': F7List,
        'f7-list-item': F7ListItem,
        'f7-preloader': { template: '<span class="loading" />' },
        'oh-icon': true,
        GenericWidgetComponent
      },
      mocks: { $t: (key: string) => key }
    }
  })
}

describe('top-bar-sheet.vue', () => {
  beforeEach(() => {
    getItemByName.mockReset()
    barSheet.mode = 'none'
    barSheet.names = []
    barSheet.overview = []
  })

  it('shows that it loads instead of the empty text while the Items arrive', async () => {
    const answer = deferred<{ name: string }>()
    getItemByName.mockReturnValue(answer.promise)
    const wrapper = sheet()
    barSheet.names = ['A']
    barSheet.mode = 'items'
    await nextTick()
    expect(wrapper.find('.loading').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('topbar.sheet.empty')
    answer.resolve({ name: 'A' })
    await flushPromises()
    expect(wrapper.find('.list').text()).toBe('A')
  })

  it('drops the answer to an earlier request', async () => {
    const slow = deferred<{ name: string }>()
    const fast = deferred<{ name: string }>()
    getItemByName.mockImplementation(async ({ itemName }: { itemName: string }) => (itemName === 'Old' ? slow.promise : fast.promise))
    const wrapper = sheet()
    barSheet.names = ['Old']
    barSheet.mode = 'items'
    await nextTick()
    barSheet.names = ['New']
    await nextTick()
    fast.resolve({ name: 'New' })
    await flushPromises()
    slow.resolve({ name: 'Old' })
    await flushPromises()
    expect(wrapper.find('.list').text()).toBe('New')
  })

  it("opens a row's own action", async () => {
    const open = vi.fn()
    const wrapper = sheet()
    barSheet.overview = [{ id: 'a', icon: '', color: undefined, title: 'A', value: '1', open }]
    barSheet.mode = 'overview'
    await nextTick()
    await wrapper.find('a.item-link').trigger('click')
    expect(open).toHaveBeenCalledOnce()
  })

  it('lets go of the overview rows when it closes', async () => {
    const wrapper = sheet()
    barSheet.overview = [{ id: 'a', icon: '', color: undefined, title: 'A', value: '1', open: () => {} }]
    barSheet.mode = 'overview'
    await nextTick()
    wrapper.findComponent(F7Sheet).vm.$emit('sheet:closed')
    await nextTick()
    expect(barSheet.mode).toBe('none')
    expect(barSheet.overview).toEqual([])
  })
})
