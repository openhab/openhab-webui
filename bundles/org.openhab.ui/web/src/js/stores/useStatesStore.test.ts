import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

import * as api from '@/api'
import sse from '@/js/openhab/sse'
import { isTrackableProp, useStatesStore } from './useStatesStore'

vi.mock('@/api', () => ({ updateItemListForStateUpdates: vi.fn(async () => {}) }))
vi.mock('@/js/openhab/sse', () => ({ default: { connectStateTracker: vi.fn(), close: vi.fn() } }))

const INVALID_ITEM_NAMES = ['31.822000000000006 W', '42', '', 'My Item', 'My-Item', 'Küche', 'Item\n']

describe('isTrackableProp', () => {
  it.each(['Kitchen_Light', '_item', 'a1', 'ON'])('accepts the valid Item name %j', (name) => {
    expect(isTrackableProp(name)).toBe(true)
  })

  it.each([...INVALID_ITEM_NAMES, 'undefined', 'toString', '__v_isRef', Symbol('test'), undefined, 42])('rejects %j', (name) => {
    expect(isTrackableProp(name)).toBe(false)
  })
})

describe('useStatesStore Item tracking', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    setActivePinia(createPinia())
    vi.spyOn(sse, 'connectStateTracker').mockImplementation((_path: string, ready: (connectionId: string) => void) => {
      ready('connection')
      return {} as ReturnType<typeof sse.connectStateTracker>
    })
  })

  afterEach(() => {
    useStatesStore().stopTrackingStates()
    vi.useRealTimers()
  })

  it('does not subscribe to invalid Item names', async () => {
    const store = useStatesStore()
    store.startTrackingStates()
    vi.mocked(api.updateItemListForStateUpdates).mockClear()

    for (const name of INVALID_ITEM_NAMES) {
      expect(store.trackedItems[name].state).toBe('-')
      expect(store.getTrackedItem(name).state).toBe('-')
    }
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(api.updateItemListForStateUpdates).not.toHaveBeenCalled()
  })

  it('subscribes only to the valid Item names', async () => {
    const store = useStatesStore()
    store.startTrackingStates()
    vi.mocked(api.updateItemListForStateUpdates).mockClear()

    void store.trackedItems['31.822 W']
    void store.trackedItems['Kitchen_Light']
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(api.updateItemListForStateUpdates).toHaveBeenCalledExactlyOnceWith({ connectionId: 'connection', body: ['Kitchen_Light'] })
  })
})
