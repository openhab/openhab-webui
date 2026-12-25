import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  stored: null as null | { value: unknown }
}))

vi.mock('framework7-vue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('framework7-vue')>()),
  f7: { device: { desktop: true }, actions: { create: () => ({ open: () => {} }) } }
}))
// the parameters are shown, so a test can see what goes into a text
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key) })
}))
vi.mock('@/js/topbar/topbar-live', async () => {
  const { shallowRef } = await import('vue')
  mocks.stored = shallowRef(null)
  return {
    definition: mocks.stored,
    hasStoredDefinition: shallowRef(true),
    loadDefinition: mocks.load,
    saveDefinition: mocks.save,
    removeDefinition: vi.fn()
  }
})
vi.mock('@/components/topbar/top-status-bar.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/config/config-sheet.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/config/controls/script-editor.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/js/stores/useUIOptionsStore', () => ({ useUIOptionsStore: () => ({ hideTopBar: false }) }))
vi.mock('@/js/dialog-promises', () => ({ showConfirmDialog: vi.fn(), showToast: vi.fn() }))

import TopbarEdit from './topbar-edit.vue'

const chip = (id: string) => ({ id, kind: 'item', item: id })

const F7Button = {
  props: ['active', 'fill', 'text'],
  template: '<button class="f7-button"><slot />{{ text }}</button>'
}
const stubs = {
  'f7-page': { template: '<div class="page"><slot /></div>' },
  'f7-navbar': { template: '<div><slot /></div>' },
  'f7-toolbar': { template: '<div class="toolbar"><slot /></div>' },
  'f7-link': { template: '<a class="f7-link"><slot /></a>' },
  'f7-tabs': { template: '<div><slot /></div>' },
  'f7-tab': { template: '<div class="tab"><slot /></div>' },
  'f7-block': { template: '<div><slot /></div>' },
  'f7-segmented': { template: '<div><slot /></div>' },
  'f7-button': F7Button,
  'f7-list': { template: '<ul><slot /></ul>' },
  'f7-list-item': { template: '<li><slot /></li>' },
  'f7-list-button': { template: '<button><slot /></button>' },
  'f7-list-input': true,
  'f7-toggle': true,
  'f7-preloader': true,
  'f7-popup': { template: '<div><slot /></div>' },
  'f7-nav-left': true,
  'f7-nav-right': true,
  'f7-nav-title': true,
  'f7-col': true,
  'oh-nav-content': {
    props: ['saveLink', 'disableSaveLink'],
    template: '<div />'
  },
  'oh-icon': true,
  'group-box': { template: '<div><slot name="after-title" /><slot /></div>' }
}

let wrapper: VueWrapper | null = null

async function open(chips: unknown[] = [chip('a'), chip('b')]) {
  mocks.stored!.value = { chips }
  wrapper = mount(TopbarEdit, {
    attachTo: document.body,
    global: { stubs, mocks: { $t: (key: string) => key, $device: { desktop: true } } }
  })
  await flushPromises()
  return wrapper
}

const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }))

// the add button of the page changes the draft
async function change(w: VueWrapper) {
  const vm = w.vm as unknown as { $: { setupState: { draft: { chips: unknown[] } } } }
  const state = vm.$.setupState
  state.draft = { ...state.draft, chips: [...state.draft.chips, chip('c')] }
  await nextTick()
}

describe('topbar-edit.vue', () => {
  beforeEach(() => {
    mocks.load.mockReset().mockResolvedValue(undefined)
    mocks.save.mockReset().mockResolvedValue(undefined)
    mocks.stored!.value = null
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    document.body.innerHTML = ''
  })

  describe('when the stored bar cannot be read', () => {
    it('does not offer the code tab', async () => {
      mocks.load.mockRejectedValue(new Error('down'))
      const w = await open()
      expect(w.text()).toContain('settings.topbar.load.error')
      expect(w.findAll('.f7-link').map((l) => l.text())).toEqual(['Design'])
    })
    it('offers both tabs once it is read', async () => {
      const w = await open()
      expect(w.findAll('.f7-link').map((l) => l.text())).toEqual(['Design', 'Code'])
    })
  })

  describe('Ctrl-S', () => {
    it('saves a changed bar', async () => {
      const w = await open()
      await change(w)
      press()
      await flushPromises()
      expect(mocks.save).toHaveBeenCalledTimes(1)
    })
    it('does nothing while nothing has changed', async () => {
      await open()
      press()
      await flushPromises()
      expect(mocks.save).not.toHaveBeenCalled()
    })
    it('does nothing while a popup or a dialog is open', async () => {
      const w = await open()
      await change(w)
      for (const cls of ['popup', 'dialog']) {
        const overlay = document.createElement('div')
        overlay.className = `${cls} modal-in`
        document.body.append(overlay)
        press()
        await flushPromises()
        overlay.remove()
      }
      expect(mocks.save).not.toHaveBeenCalled()
    })
    it('saves while a toast shows', async () => {
      const w = await open()
      await change(w)
      const toast = document.createElement('div')
      toast.className = 'toast modal-in'
      document.body.append(toast)
      press()
      await flushPromises()
      expect(mocks.save).toHaveBeenCalledTimes(1)
    })
    it('does not start a second save while one is running', async () => {
      let finish!: () => void
      mocks.save.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
      const w = await open()
      await change(w)
      press()
      await flushPromises()
      press()
      await flushPromises()
      expect(mocks.save).toHaveBeenCalledTimes(1)
      finish()
    })
    it('stores only the fields of the kind of each chip', async () => {
      const w = await open([{ id: 'a', kind: 'group', group: 'G', item: 'Old' }, chip('b')])
      await change(w)
      press()
      await flushPromises()
      expect(mocks.save.mock.calls[0][0].chips[0]).toEqual({ id: 'a', kind: 'group', group: 'G' })
    })
  })

  describe('the chip list', () => {
    type Texts = { summaryOf: (chip: unknown) => string; warningOf: (chip: unknown) => string }
    const texts = (w: VueWrapper) => (w.vm as unknown as { $: { setupState: Texts } }).$.setupState

    it('names a way to combine the bar does not know as the count the bar shows, and lists it as not used', async () => {
      const w = await open()
      const median = { id: 'g', kind: 'group', group: 'G', aggregate: 'median' }
      expect(texts(w).summaryOf(median)).toContain('"aggregate":"settings.topbar.aggregate.count"')
      expect(texts(w).summaryOf(median)).not.toContain('settings.topbar.aggregate.median')
      expect(texts(w).warningOf(median)).toBe('settings.topbar.warn.entries {"entries":"aggregate: median"}')
    })
    it('tells about a level that may be mistyped apart from what is not used', async () => {
      const w = await open()
      const item = { id: 'i', kind: 'item', item: 'I', attention: ['!= ONLINE : Alarm', '> 5 : red'] }
      expect(texts(w).warningOf(item)).toBe(
        'settings.topbar.warn.entries {"entries":"> 5 : red"} · settings.topbar.warn.mistyped {"entries":"!= ONLINE : Alarm"}'
      )
    })
  })

  describe('the Reorder button', () => {
    const reorder = (w: VueWrapper) => w.findAll('button.f7-button').find((b) => b.text().includes('settings.topbar.reorder'))

    it('announces whether it is on', async () => {
      const w = await open()
      expect(reorder(w)!.attributes('aria-pressed')).toBe('false')
      await reorder(w)!.trigger('click')
      expect(reorder(w)!.attributes('aria-pressed')).toBe('true')
    })
    it('ends the mode when the button goes away, so that it is off when it comes back', async () => {
      const w = await open()
      await reorder(w)!.trigger('click')
      const state = (w.vm as unknown as { $: { setupState: { draft: { chips: unknown[] }; reordering: boolean } } }).$.setupState
      state.draft = { ...state.draft, chips: [chip('a')] }
      await nextTick()
      expect(reorder(w)).toBeUndefined()
      expect(state.reordering).toBe(false)
      state.draft = { ...state.draft, chips: [chip('a'), chip('b')] }
      await nextTick()
      expect(reorder(w)!.attributes('aria-pressed')).toBe('false')
    })
  })
})
