import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OhSheet from './oh-sheet.vue'

enableAutoUnmount(afterEach)

const { widget } = vi.hoisted(() => ({ widget: vi.fn() }))

vi.mock('@/js/stores/useComponentsStore', () => ({
  useComponentsStore: () => ({ widget, page: () => null })
}))
vi.mock('@/js/stores/useStatesStore', () => ({
  useStatesStore: () => ({ trackedItems: {} })
}))
vi.mock('@/js/stores/useUserStore', () => ({
  useUserStore: () => ({ user: null })
}))
vi.mock('@/js/composables/useViewArea.ts', () => ({ useViewArea: () => {} }))
vi.mock('@/components/widgets/layout/oh-layout-page.vue', () => ({ default: { template: '<div />' } }))

function sheetProps(config?: Record<string, unknown>) {
  widget.mockReturnValue({ component: 'div', config })
  const wrapper = mount(OhSheet, {
    props: { uid: 'widget:test', modalConfig: {} },
    global: {
      stubs: {
        'f7-sheet': { name: 'f7-sheet', props: ['swipeToClose', 'swipeHandler'], template: '<div><slot /></div>' },
        'f7-toolbar': true,
        'f7-link': true,
        'generic-widget-component': true
      }
    }
  })
  return wrapper.getComponent({ name: 'f7-sheet' }).props()
}

describe('oh-sheet', () => {
  it('does not enable swipe to close by default', () => {
    expect(sheetProps().swipeToClose).toBe(false)
    expect(sheetProps({ style: {} }).swipeToClose).toBe(false)
  })

  it('limits swipe to close to the toolbar unless a swipe handler is configured', () => {
    expect(sheetProps({ swipeToClose: true })).toEqual({ swipeToClose: true, swipeHandler: '.toolbar' })
  })

  it('uses the configured swipe handler', () => {
    expect(sheetProps({ swipeToClose: true, swipeHandler: '.my-header' }).swipeHandler).toBe('.my-header')
  })
})
