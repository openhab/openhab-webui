import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  model: null as null | { ready: boolean },
  drawn: null as null | { keys: string[] }
}))

vi.mock('framework7-vue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('framework7-vue')>()),
  f7: { card: { open: mocks.open } }
}))
vi.mock('@/js/stores/useModelStore', () => ({ useModelStore: () => mocks.model }))
vi.mock('@/js/stores/useStatesStore', () => ({ useStatesStore: () => ({ trackedItems: {} }) }))
vi.mock('./homecards-grouping', () => ({ default: () => [[{ key: 'Kitchen' }, { key: 'Attic' }]] }))
vi.mock('../../components/cards/equipment-card.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    // the real card is drawn only while its `visible` expression holds
    default: defineComponent({
      props: { element: { type: Object, required: true } },
      setup: (props) => () => (mocks.drawn!.keys.includes(props.element.key as string) ? h('div', { class: 'card-expandable' }) : null)
    })
  }
})
// not drawn on the equipment tab
vi.mock('../../components/cards/location-card.vue', () => ({ default: {} }))
vi.mock('../../components/cards/property-card.vue', () => ({ default: {} }))

import ModelTab from './model-tab.vue'

// jsdom has no CSS.escape
vi.stubGlobal('CSS', { escape: (text: string) => text })

const tab = (openCard?: string) => mount(ModelTab, { props: { type: 'equipment', page: {}, openCard } })

describe('model-tab.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.open.mockClear()
    mocks.model = reactive({ ready: true })
    mocks.drawn = reactive({ keys: ['Kitchen'] })
  })

  afterEach(() => vi.useRealTimers())

  it('opens the requested card on mount and forgets the request', () => {
    const wrapper = tab('Kitchen')
    expect(mocks.open).toHaveBeenCalledWith(wrapper.find('[data-card-key="Kitchen"] .card-expandable').element)
    expect(wrapper.emitted('card-opened')).toHaveLength(1)
    wrapper.unmount()
  })

  it('opens the requested card once the model is ready and the cards are drawn', async () => {
    mocks.model!.ready = false
    const wrapper = tab('Kitchen')
    expect(mocks.open).not.toHaveBeenCalled()
    expect(wrapper.emitted('card-opened')).toBeUndefined()
    mocks.model!.ready = true
    await nextTick()
    expect(mocks.open).toHaveBeenCalledWith(wrapper.find('[data-card-key="Kitchen"] .card-expandable').element)
    wrapper.unmount()
  })

  it('opens a card that is drawn a moment after the tab', async () => {
    const wrapper = tab('Attic')
    expect(mocks.open).not.toHaveBeenCalled()
    mocks.drawn!.keys.push('Attic')
    await nextTick()
    vi.advanceTimersByTime(200)
    expect(mocks.open).toHaveBeenCalledWith(wrapper.find('[data-card-key="Attic"] .card-expandable').element)
    expect(wrapper.emitted('card-opened')).toHaveLength(1)
    wrapper.unmount()
  })

  it('forgets a request for a card that is still not drawn after 3 s', () => {
    const wrapper = tab('Attic')
    vi.advanceTimersByTime(2_800)
    expect(wrapper.emitted('card-opened')).toBeUndefined()
    vi.advanceTimersByTime(200)
    expect(wrapper.emitted('card-opened')).toHaveLength(1)
    expect(mocks.open).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('stops waiting for the card when the tab goes', () => {
    const wrapper = tab('Attic')
    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('opens a card asked for while the tab shows, and none without a request', async () => {
    const wrapper = tab()
    expect(mocks.open).not.toHaveBeenCalled()
    await wrapper.setProps({ openCard: 'Kitchen' })
    expect(mocks.open).toHaveBeenCalledOnce()
    wrapper.unmount()
  })
})
