import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

import { useStatesStore } from '@/js/stores/useStatesStore'
import ohContext from './oh-context.vue'

/** Runs the beforeMount hook with constants that read the given Items and returns the evaluated constants. */
function beforeMountWith(constants: Record<string, string>): Record<string, string> {
  const statesStore = useStatesStore()
  const component = {
    context: { store: statesStore.trackedItems, component: { config: { constants } } },
    const: {},
    localCtxVars: {},
    statesStore,
    evaluateExpression: (_key: string, itemName: string, context: any) => context.store[itemName].state,
    collectMissingItems: (ohContext as any).methods.collectMissingItems
  }
  ;(ohContext as any).beforeMount.call(component)
  return component.const
}

describe('oh-context.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('re-evaluates constants once the Item states have arrived', async () => {
    const constants = beforeMountWith({ light: 'Kitchen_Light' })
    expect(constants.light).toBe('-')

    useStatesStore().setItemState('Kitchen_Light', { state: 'ON', type: 'OnOff' })
    await nextTick()
    expect(constants.light).toBe('ON')
  })

  it('does not wait for the state of an invalid Item name', async () => {
    const constants = beforeMountWith({ light: 'Kitchen_Light', invalid: '31.822 W' })

    useStatesStore().setItemState('Kitchen_Light', { state: 'ON', type: 'OnOff' })
    await nextTick()
    expect(constants).toEqual({ light: 'ON', invalid: '-' })
  })
})
