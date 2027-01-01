import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive, ref, type Ref } from 'vue'

type Ready = (connectionId: string) => void
type Update = (states: Record<string, { state: string; type: string }>) => void

// only the server, the model and the size of the window are stand-ins; the bar runs on the real states store
const mocks = vi.hoisted(() => ({
  model: null as unknown as { ready: boolean; equipment: unknown[]; locations: unknown[]; properties: unknown[] },
  viewport: null as unknown as Ref<number>,
  streams: [] as Array<{ ready: Ready; update: Update }>,
  lists: [] as Array<{ connectionId: string; names: string[] }>
}))

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/js/stores/useModelStore', () => ({ useModelStore: () => mocks.model }))
vi.mock('@/js/composables/useBreakpoints', () => ({ useBreakpoints: () => ({ width: mocks.viewport }) }))
vi.mock('@/js/openhab/sse', () => ({
  default: {
    connectStateTracker: (_path: string, ready: Ready, update: Update) => mocks.streams.push({ ready, update }),
    close: () => {}
  }
}))
vi.mock('@/api', () => ({
  updateItemListForStateUpdates: vi.fn().mockImplementation(async ({ connectionId, body }: { connectionId: string; body: string[] }) => {
    mocks.lists.push({ connectionId, names: [...body].sort() })
    await Promise.resolve()
  })
}))

import { useStatesStore } from '@/js/stores/useStatesStore'
import TopStatusBar from './top-status-bar.vue'

const contact = (name: string) => ({
  name,
  type: 'Contact',
  metadata: { semantics: { value: 'Point_Status', config: { relatesTo: 'Property_Opening' } } }
})
const window_ = (name: string) => ({
  name,
  type: 'Group',
  metadata: { semantics: { value: 'Equipment_Window' } },
  points: [contact(`${name}_contact`)]
})
const alarm = { name: 'Leak', type: 'Switch', metadata: { semantics: { value: 'Point_Alarm' } } }
const room = { name: 'Room', points: [alarm] }

const rect = (el: Element, left: number, right: number) => (el.getBoundingClientRect = () => ({ left, right }) as DOMRect)

let wrapper: VueWrapper

/** Mounts the bar in the right part of a navbar: the menu button ends at 50, the title at 160, the buttons start at 800. */
function bar(navbarClass: string) {
  const page = document.createElement('div')
  page.className = 'page'
  page.innerHTML = `<div class="navbar ${navbarClass}"><div class="navbar-inner"><div class="left"></div><div class="title">Home</div></div></div>`
  document.body.appendChild(page)
  const navbar = page.querySelector('.navbar') as HTMLElement
  rect(navbar.querySelector('.left') as Element, 0, 50)
  Range.prototype.getBoundingClientRect = () => ({ left: 60, right: 160 }) as DOMRect
  wrapper = mount(TopStatusBar, {
    props: { cardShows: () => true },
    // the test utils put a new element here, which stands for the right part of the navbar
    attachTo: navbar.querySelector('.navbar-inner') as Element,
    global: { stubs: { 'f7-icon': true }, mocks: { $t: (key: string) => key } }
  })
  rect(wrapper.element.parentElement as Element, 800, 900)
  return { page, navbar, style: () => (wrapper.element as HTMLElement).style }
}

const labels = () => wrapper.findAll('.top-bar-chip').map((c) => c.attributes('aria-label'))

/** Gives the store the time to collect the Items that were read and to send the list. */
async function settle() {
  await flushPromises()
  await vi.advanceTimersByTimeAsync(300)
  await flushPromises()
}

/** The page starts to track states, as Home does when it shows; returns how the server sends states. */
async function startPage(connectionId: string) {
  useStatesStore().startTrackingStates()
  const stream = mocks.streams.at(-1)!
  stream.ready(connectionId)
  await settle()
  return async (states: Record<string, string>) => {
    stream.update(Object.fromEntries(Object.entries(states).map(([name, state]) => [name, { state, type: 'OnOff' }])))
    await settle()
  }
}

describe('top-status-bar.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'debug').mockImplementation(() => {})
    setActivePinia(createPinia())
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      }
    )
    mocks.streams = []
    mocks.lists = []
    mocks.viewport = ref(1280)
    mocks.model = reactive({
      ready: true,
      equipment: [{ equipment: [window_('W1'), window_('W2')] }],
      locations: [{ item: room }],
      properties: []
    })
  })

  afterEach(() => {
    wrapper.unmount()
    useStatesStore().stopTrackingStates()
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('asks the server for its Items, counts them as the states arrive and shows nothing at zero', async () => {
    bar('navbar-large')
    await settle()
    const send = await startPage('a')
    expect(mocks.lists.at(-1)).toEqual({ connectionId: 'a', names: ['Leak', 'W1_contact', 'W2_contact'] })
    expect(labels()).toEqual([])
    await send({ W1_contact: 'OPEN', W2_contact: 'CLOSED', Leak: 'OFF' })
    expect(labels()).toEqual(['topbar.kind.windows.title: 1 topbar.kind.windows.word'])
    await send({ W2_contact: 'OPEN' })
    expect(wrapper.find('.top-bar-chip-value').text()).toBe('2')
    await send({ W1_contact: 'CLOSED', W2_contact: 'CLOSED' })
    expect(labels()).toEqual([])
  })

  it('asks for its Items again on the new stream when the page tracks states again', async () => {
    bar('navbar-large')
    await settle()
    await startPage('a')
    useStatesStore().stopTrackingStates()
    await settle()
    const send = await startPage('b')
    expect(mocks.lists.at(-1)).toEqual({ connectionId: 'b', names: ['Leak', 'W1_contact', 'W2_contact'] })
    await send({ W1_contact: 'OPEN' })
    expect(labels()).toHaveLength(1)
  })

  it('counts the devices once the model has arrived', async () => {
    mocks.model.ready = false
    bar('navbar-large')
    const send = await startPage('a')
    expect(mocks.lists.at(-1)?.names).toEqual([])
    mocks.model.ready = true
    await settle()
    await send({ W1_contact: 'OPEN' })
    expect(labels()).toHaveLength(1)
  })

  it('asks for the card of a chip, and cannot be tapped without a card that Home shows', async () => {
    bar('navbar-large')
    const send = await startPage('a')
    await send({ W1_contact: 'OPEN', Leak: 'ON' })
    const [windows, alarms] = wrapper.findAll('.top-bar-chip')
    await windows.trigger('click')
    expect(wrapper.emitted('open')).toEqual([[{ tab: 'equipment', key: 'Window' }]])
    expect(alarms.attributes('disabled')).toBeDefined()
    await wrapper.setProps({ cardShows: (card: { key: string }) => card.key !== 'Window' })
    expect(wrapper.find('.top-bar-chip').attributes('disabled')).toBeDefined()
  })

  it('asks for nothing while its page is behind another one, keeps its chips there, and asks again when the page is back', async () => {
    const { page } = bar('navbar-large')
    await settle()
    await (
      await startPage('a')
    )({ W1_contact: 'OPEN' })
    page.dispatchEvent(new CustomEvent('page:beforeout', { bubbles: true }))
    useStatesStore().stopTrackingStates()
    await settle()
    expect(labels()).toHaveLength(1)
    await startPage('other page')
    expect(mocks.lists.at(-1)).toEqual({ connectionId: 'other page', names: [] })
    useStatesStore().stopTrackingStates()
    page.dispatchEvent(new CustomEvent('page:afterin', { bubbles: true }))
    await startPage('b')
    expect(mocks.lists.at(-1)).toEqual({ connectionId: 'b', names: ['Leak', 'W1_contact', 'W2_contact'] })
  })

  it('starts after the menu button in a large navbar and after the title in a regular one', async () => {
    const { navbar, style } = bar('navbar-large')
    navbar.classList.add('navbar-large-collapsed')
    await settle()
    expect([style().left, style().maxWidth]).toEqual(['-632px', '624px'])
    navbar.classList.remove('navbar-large-collapsed')
    await settle()
    expect([style().left, style().maxWidth]).toEqual(['-742px', '734px'])
  })

  it('makes room for a longer title when another tab shows', async () => {
    const { navbar, style } = bar('')
    await settle()
    Range.prototype.getBoundingClientRect = () => ({ left: 60, right: 260 }) as DOMRect
    navbar.querySelector('.title')!.textContent = 'Equipment'
    await settle()
    expect([style().left, style().maxWidth]).toEqual(['-532px', '524px'])
  })

  it('shows in a regular navbar only on a wide screen, and asks for no Items while it does not show', async () => {
    mocks.viewport.value = 400
    const { style } = bar('')
    const send = await startPage('a')
    expect(style().display).toBe('none')
    expect(mocks.lists.at(-1)?.names).toEqual([])
    mocks.viewport.value = 1280
    await settle()
    expect(style().display).toBe('')
    expect(mocks.lists.at(-1)?.names).toEqual(['Leak', 'W1_contact', 'W2_contact'])
    await send({ W1_contact: 'OPEN' })
    expect(labels()).toHaveLength(1)
  })
})
