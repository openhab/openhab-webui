import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, reactive, ref } from 'vue'

const { evaluateExpression, loadDefinition, performAction, viewer } = vi.hoisted(() => ({
  evaluateExpression: vi.fn((_key: string, text: string) => text.slice(1)),
  loadDefinition: vi.fn(async () => {}),
  performAction: vi.fn(),
  viewer: { noAuth: true, user: null as null | { name: string }, admin: true }
}))

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/js/stores/useStatesStore', async () => {
  const { reactive } = await import('vue')
  const store = { itemStates: reactive(new Map()) }
  return { useStatesStore: () => store }
})
vi.mock('@/js/stores/useUIOptionsStore', async () => {
  const { reactive } = await import('vue')
  const options = reactive({ hideTopBar: false })
  return { useUIOptionsStore: () => options }
})
vi.mock('@/js/stores/useUserStore', () => ({
  useUserStore: () => ({ noAuth: viewer.noAuth, user: viewer.user, isAdmin: () => viewer.admin })
}))
vi.mock('@/js/stores/useRuntimeStore', () => ({ useRuntimeStore: () => ({ measurementSystem: 'SI', apiEndpoint: () => true }) }))
vi.mock('@/components/widgets/useWidgetAction', () => ({ useWidgetAction: () => ({ performAction }) }))
vi.mock('@/components/widgets/useWidgetExpression', () => ({ useWidgetExpression: () => ({ evaluateExpression }) }))
vi.mock('@/js/composables/useBreakpoints', () => ({ useBreakpoints: () => ({ width: ref(1280) }) }))
vi.mock('@/js/topbar/topbar-live', () => ({
  barSheet: reactive({ mode: 'none', title: '', overview: [], names: [] }),
  definition: ref(null),
  groupMembers: () => undefined,
  loadDefinition,
  openHouseKind: vi.fn(),
  showItems: vi.fn(),
  register: () => 1,
  release: vi.fn(),
  semanticEntries: ref([]),
  update: vi.fn()
}))

import type { WidgetContext } from '@/components/widgets/types'
import type { TopBarDefinition } from '@/js/topbar/topbar-config'
import { barSheet, definition, update } from '@/js/topbar/topbar-live'
import { useStatesStore } from '@/js/stores/useStatesStore'
import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import TopStatusBar from './top-status-bar.vue'

const preview = {
  showTo: 'all',
  showOn: 'all',
  phoneOverflow: 'scroll',
  chips: ['a', 'b', 'c'].map((id, i) => ({ id, kind: 'expression', expression: `=${i + 1}` }))
} as unknown as TopBarDefinition

function bar(definition: TopBarDefinition = preview) {
  return mount(TopStatusBar, {
    props: { preview: definition, inline: true, phone: true },
    attachTo: document.body,
    global: { stubs: { 'oh-icon': true, 'f7-icon': true }, mocks: { $t: (key: string) => key } }
  })
}

// a row 100 px wide with 300 px of chips, scrolled to `left`
function scrollTo(el: HTMLElement, left: number) {
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: 100 })
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: 300 })
  el.scrollLeft = left
  el.dispatchEvent(new Event('scroll'))
}

describe('top-status-bar.vue', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    definition.value = null
    useStatesStore().itemStates.clear()
    useUIOptionsStore().hideTopBar = false
    Object.assign(viewer, { noAuth: true, user: null, admin: true })
    vi.unstubAllGlobals()
  })

  it('keeps the arrows and passes the focus on when one reaches the end of the row', async () => {
    const wrapper = bar()
    await nextTick()
    const row = wrapper.find('.top-bar-chips').element as HTMLElement
    scrollTo(row, 0)
    await nextTick()
    const leftArrow = wrapper.find('.top-bar-arrow-left')
    const rightArrow = wrapper.find('.top-bar-arrow-right')
    expect(leftArrow.attributes('disabled')).toBeDefined()
    expect(rightArrow.attributes('disabled')).toBeUndefined()
    ;(rightArrow.element as HTMLElement).focus()
    scrollTo(row, 200)
    await nextTick()
    await nextTick()
    expect(wrapper.find('.top-bar-arrow-right').exists()).toBe(true)
    expect(rightArrow.attributes('disabled')).toBeDefined()
    expect(document.activeElement).toBe(leftArrow.element)
    wrapper.unmount()
  })

  it('pages without smooth scrolling when motion is reduced', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }))
    const wrapper = bar()
    await nextTick()
    const row = wrapper.find('.top-bar-chips').element as HTMLElement
    const scrollBy = vi.fn()
    row.scrollBy = scrollBy as unknown as HTMLElement['scrollBy']
    scrollTo(row, 0)
    await nextTick()
    await wrapper.find('.top-bar-arrow-right').trigger('click')
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'auto' }))
    wrapper.unmount()
  })

  it('evaluates the shortcuts of an expression against the states the bar shows', async () => {
    evaluateExpression.mockClear()
    const { itemStates } = useStatesStore()
    itemStates.set('Wan', { state: 'ONLINE' })
    const wrapper = bar({ ...preview, chips: [{ id: 'x', kind: 'expression', expression: `=@@'Wan'` }] } as unknown as TopBarDefinition)
    await nextTick()
    // a second state within the throttle interval reaches the store, not yet the chips
    itemStates.set('Wan', { state: 'OFFLINE' })
    await nextTick()
    expect(evaluateExpression).toHaveBeenCalledWith(expect.any(String), `=(items['Wan'].state)`, expect.anything())
    const context = evaluateExpression.mock.lastCall?.[2] as unknown as WidgetContext
    expect(context.store.Wan.state).toBe('ONLINE')
    wrapper.unmount()
  })

  it('anchors the action of a chip opened from the overview to that chip in the bar, which stays when the sheet closes', async () => {
    performAction.mockClear()
    definition.value = {
      ...preview,
      chips: [{ id: 'p', kind: 'expression', expression: '=1', attention: ['> 0'], action: 'popover', actionModal: 'widget:x' }]
    } as unknown as TopBarDefinition
    const wrapper = mount(TopStatusBar, {
      props: { inline: true, phone: true },
      attachTo: document.body,
      global: { stubs: { 'oh-icon': true, 'f7-icon': true }, mocks: { $t: (key: string) => key } }
    })
    await nextTick()
    await wrapper.find('.top-bar-badge').trigger('click')
    expect(barSheet.overview).toHaveLength(1)
    barSheet.overview[0]!.open()
    expect(barSheet.mode).toBe('none')
    expect(performAction).toHaveBeenCalledOnce()
    const [event] = performAction.mock.lastCall as [Event]
    expect(event.target).toBe(wrapper.find('[data-chip="p"]').element)
    expect(document.body.contains(event.target as Node)).toBe(true)
    wrapper.unmount()
  })

  it('anchors the action of a chip the bar has no room for to the "+N" chip that opened the sheet', async () => {
    performAction.mockClear()
    definition.value = {
      ...preview,
      phoneOverflow: 'more',
      chips: ['a', 'b', 'c', 'd'].map((id) => ({
        id,
        kind: 'expression',
        expression: '=12345',
        action: 'popover',
        actionModal: 'widget:x'
      }))
    } as unknown as TopBarDefinition
    const wrapper = mount(TopStatusBar, {
      props: { inline: true, phone: true },
      attachTo: document.body,
      global: { stubs: { 'oh-icon': true, 'f7-icon': true }, mocks: { $t: (key: string) => key } }
    })
    ;(wrapper.vm as unknown as { $: { setupState: { width: number } } }).$.setupState.width = 120
    await nextTick()
    const more = wrapper.find('.top-bar-chip-more')
    expect(more.exists()).toBe(true)
    await more.trigger('click')
    const drawn = new Set(wrapper.findAll('[data-chip]').map((c) => (c.element as HTMLElement).dataset.chip))
    const hidden = barSheet.overview.find((row) => !drawn.has(row.id))
    expect(hidden).toBeDefined()
    hidden!.open()
    const [event] = performAction.mock.lastCall as [Event]
    expect(event.target).toBe(more.element)
    expect(document.body.contains(event.target as Node)).toBe(true)
    wrapper.unmount()
  })

  it('reads the stored bar only while the bar is not hidden on this device', async () => {
    const options = useUIOptionsStore()
    options.hideTopBar = true
    loadDefinition.mockClear()
    const wrapper = bar()
    await nextTick()
    expect(loadDefinition).not.toHaveBeenCalled()
    options.hideTopBar = false
    await nextTick()
    expect(loadDefinition).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('shows nothing and needs no Items, Groups or model while the site has the bar off, and needs them once it is on', async () => {
    const chips = [
      { id: 'a', kind: 'item', item: 'A' },
      { id: 'g', kind: 'group', group: 'G' },
      { id: 's', kind: 'semantic', preset: 'lights' }
    ]
    definition.value = { ...preview, showTo: 'none', chips } as unknown as TopBarDefinition
    vi.mocked(update).mockClear()
    const wrapper = mount(TopStatusBar, {
      props: { home: true },
      attachTo: document.body,
      global: { stubs: { 'oh-icon': true, 'f7-icon': true }, mocks: { $t: (key: string) => key } }
    })
    ;(wrapper.vm as unknown as { $: { setupState: { largeNavbar: boolean } } }).$.setupState.largeNavbar = false
    await nextTick()
    expect(wrapper.findAll('[data-chip]')).toHaveLength(0)
    expect((wrapper.element as HTMLElement).style.display).toBe('none')
    expect(vi.mocked(update).mock.lastCall).toEqual([1, { names: [], semantic: false, groups: [] }])

    definition.value = { ...definition.value!, showTo: 'users' }
    await nextTick()
    expect(vi.mocked(update).mock.lastCall).toEqual([1, { names: ['A'], semantic: true, groups: ['G'] }])
    expect((wrapper.element as HTMLElement).style.display).toBe('')

    definition.value = { ...definition.value!, showTo: 'none' }
    await nextTick()
    expect(vi.mocked(update).mock.lastCall).toEqual([1, { names: [], semantic: false, groups: [] }])
    wrapper.unmount()
  })

  it.each([
    ['a visitor', { noAuth: false, user: null, admin: false }],
    ['a user', { noAuth: false, user: { name: 'u' }, admin: false }],
    ['an administrator', { noAuth: false, user: { name: 'a' }, admin: true }]
  ])(
    'shows %s no bar while the site has it off, whatever the device switch says, and the bar once it is on for everyone',
    async (_who, who) => {
      Object.assign(viewer, who)
      definition.value = { ...preview, showTo: 'none', chips: [{ id: 'a', kind: 'item', item: 'A' }] } as unknown as TopBarDefinition
      vi.mocked(update).mockClear()
      const wrapper = mount(TopStatusBar, {
        props: { home: true },
        attachTo: document.body,
        global: { stubs: { 'oh-icon': true, 'f7-icon': true }, mocks: { $t: (key: string) => key } }
      })
      ;(wrapper.vm as unknown as { $: { setupState: { largeNavbar: boolean } } }).$.setupState.largeNavbar = false
      await nextTick()
      const shown = () => (wrapper.element as HTMLElement).style.display !== 'none'
      const empty = [1, { names: [], semantic: false, groups: [] }]
      expect(shown()).toBe(false)
      expect(vi.mocked(update).mock.lastCall).toEqual(empty)

      useUIOptionsStore().hideTopBar = true
      await nextTick()
      expect(shown()).toBe(false)
      expect(vi.mocked(update).mock.lastCall).toEqual(empty)

      useUIOptionsStore().hideTopBar = false
      definition.value = { ...definition.value!, showTo: 'all' }
      await nextTick()
      expect(shown()).toBe(true)
      expect(vi.mocked(update).mock.lastCall).toEqual([1, { names: ['A'], semantic: false, groups: [] }])
      wrapper.unmount()
    }
  )

  it('still draws the preview of a bar that is off for the site', async () => {
    const wrapper = bar({ ...preview, showTo: 'none' } as unknown as TopBarDefinition)
    await nextTick()
    expect(wrapper.findAll('[data-chip]').length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it('logs a failed read of the stored bar instead of leaving it unhandled', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const failure = new Error('Service Unavailable')
    loadDefinition.mockRejectedValueOnce(failure)
    const wrapper = bar()
    await flushPromises()
    expect(warn).toHaveBeenCalledWith('Top bar: could not read the stored bar', failure)
    warn.mockRestore()
    wrapper.unmount()
  })
})
