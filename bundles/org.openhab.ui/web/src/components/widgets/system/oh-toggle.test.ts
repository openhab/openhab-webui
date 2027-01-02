import { enableAutoUnmount, mount } from '@vue/test-utils'
import Framework7 from 'framework7'
import Toggle from 'framework7/components/toggle'
import { f7App } from 'framework7-vue'
import { computed, h, nextTick, reactive, type Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OhToggle from './oh-toggle.vue'

enableAutoUnmount(afterEach)

// the real toggle is required, as it also emits toggle:change when the state changes
Framework7.use(Toggle)

const sendCommand = vi.hoisted(() => vi.fn())

vi.mock('@/js/stores/useStatesStore', () => ({
  useStatesStore: () => ({ sendCommand })
}))

vi.mock('@/components/widgets/useWidgetContext', () => ({
  useWidgetContext: (context: Ref<{ config: Record<string, unknown> }>) => ({
    config: computed(() => context.value.config)
  })
}))

function mountToggle(context: object) {
  const wrapper = mount(() => h(f7App, null, () => h(OhToggle, { context })))
  return wrapper.find<HTMLInputElement>('input')
}

describe('oh-toggle.vue', () => {
  beforeEach(() => {
    sendCommand.mockClear()
  })

  it('does not send a command when the Item state changes', async () => {
    const store = reactive({ Switch: { state: 'ON' } })
    const input = mountToggle({ config: { item: 'Switch' }, store })

    for (const state of ['NULL', 'ON', 'UNDEF', 'OFF', 'ON', 'OFF']) {
      store.Switch.state = state
      await nextTick()
      expect(input.element.checked).toBe(state === 'ON')
    }
    expect(sendCommand).not.toHaveBeenCalled()
  })

  it('sends a command each time it is toggled while the Item state is unknown', async () => {
    const store = reactive({ Switch: { state: 'ON' } })
    const input = mountToggle({ config: { item: 'Switch' }, store })
    store.Switch.state = 'NULL'
    await nextTick()

    await input.setValue(true)
    await input.setValue(false)
    expect(sendCommand.mock.calls).toEqual([
      ['Switch', 'ON'],
      ['Switch', 'OFF']
    ])
  })
})
