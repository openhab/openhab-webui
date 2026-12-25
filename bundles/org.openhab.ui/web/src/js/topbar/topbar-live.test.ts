import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { effectScope, nextTick, reactive } from 'vue'

const mocks = vi.hoisted(() => ({
  listComponents: vi.fn(),
  getItemByName: vi.fn(),
  updateTracking: vi.fn(),
  addComponent: vi.fn(),
  updateComponent: vi.fn(),
  removeComponent: vi.fn(),
  connectStateTracker: vi.fn(),
  close: vi.fn(),
  model: null as null | { ready: boolean; equipment: unknown[]; locations: unknown[]; properties: unknown[] }
}))

vi.mock('@/api', () => ({
  getRegisteredUiComponentsInNamespace: (...args: unknown[]) => mocks.listComponents(...args),
  getItemByName: (...args: unknown[]) => mocks.getItemByName(...args),
  updateItemListForStateUpdates: (...args: unknown[]) => mocks.updateTracking(...args),
  addUiComponentToNamespace: (...args: unknown[]) => mocks.addComponent(...args),
  updateUiComponentInNamespace: (...args: unknown[]) => mocks.updateComponent(...args),
  removeUiComponentFromNamespace: (...args: unknown[]) => mocks.removeComponent(...args)
}))
vi.mock('@/js/openhab', () => ({
  default: { sse: { connectStateTracker: (...args: unknown[]) => mocks.connectStateTracker(...args), close: mocks.close } }
}))
vi.mock('@/js/stores/useRuntimeStore', () => ({ useRuntimeStore: () => ({ apiEndpoint: () => true }) }))
vi.mock('@/js/stores/useStatesStore', () => ({ useStatesStore: () => ({ setItemState: vi.fn() }) }))
vi.mock('@/js/stores/useModelStore', () => ({ useModelStore: () => mocks.model }))
vi.mock('./house-status', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./house-status')>()),
  buildEntries: (model: { equipment: unknown[] }) => model.equipment.map((_, i) => ({ kind: 'light', names: [`E${i}`] }))
}))

type Live = typeof import('./topbar-live')
let live: Live

const component = (uid: string, chips: unknown = [{ component: 'TopBarChip', config: { id: 'a', kind: 'item', item: 'A' } }]) => ({
  uid,
  component: 'TopBar',
  config: {},
  slots: { chips }
})
const groupItem = (name: string, members: unknown[]) => ({ name, type: 'Group', members })
const item = (name: string) => ({ name, type: 'Switch' })
const failure = Object.assign(new Error('Service Unavailable'), { response: { status: 503 } })

/** The callbacks the bar gave its state stream: ready, update, error, heartbeat. */
function stream(n = 0) {
  const [, ready, , error, heartbeat] = mocks.connectStateTracker.mock.calls[n] as [
    string,
    (id: string) => void,
    unknown,
    () => void,
    (alive: boolean) => void
  ]
  return { ready, error, heartbeat }
}

beforeEach(async () => {
  vi.resetModules()
  for (const fn of Object.values(mocks)) if (typeof fn === 'function') fn.mockReset()
  mocks.connectStateTracker.mockImplementation(() => ({}))
  mocks.updateTracking.mockResolvedValue(undefined)
  mocks.model = reactive({ ready: true, equipment: [], locations: [], properties: [] })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  live = await import('./topbar-live')
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('loading the stored bar', () => {
  it('reads the list of the namespace, and stands in the defaults while nothing is stored', async () => {
    mocks.listComponents.mockResolvedValue([])
    await live.loadDefinition()
    expect(mocks.listComponents).toHaveBeenCalledWith({ namespace: 'ui:topbar' })
    expect(live.hasStoredDefinition.value).toBe(false)
    expect(live.definition.value?.chips.length).toBeGreaterThan(0)
  })

  it('reads the stored bar', async () => {
    mocks.listComponents.mockResolvedValue([component('other'), component('topbar')])
    await live.loadDefinition()
    expect(live.hasStoredDefinition.value).toBe(true)
    expect(live.definition.value?.chips.map((c) => c.id)).toEqual(['a'])
  })

  it('knows a stored component that does not parse is there, so a save replaces it', async () => {
    mocks.listComponents.mockResolvedValue([component('topbar', 'not a list')])
    await live.loadDefinition()
    expect(live.hasStoredDefinition.value).toBe(true)
  })

  it('shows no bar after a failed load, and the next load asks again', async () => {
    mocks.listComponents.mockRejectedValueOnce(failure)
    await expect(live.loadDefinition()).rejects.toBe(failure)
    expect(live.definition.value).toBeNull()

    mocks.listComponents.mockResolvedValue([component('topbar')])
    await live.loadDefinition()
    expect(mocks.listComponents).toHaveBeenCalledTimes(2)
    expect(live.definition.value?.chips.map((c) => c.id)).toEqual(['a'])
  })

  it('tries a failed load again by itself after 5 s, 30 s and then every 2 minutes while a bar is mounted', async () => {
    vi.useFakeTimers()
    mocks.listComponents.mockRejectedValue(failure)
    live.register()
    await expect(live.loadDefinition()).rejects.toBe(failure)
    for (const [wait, calls] of [
      [5_000, 2],
      [30_000, 3],
      [120_000, 4],
      [120_000, 5]
    ]) {
      await vi.advanceTimersByTimeAsync(wait - 1)
      expect(mocks.listComponents).toHaveBeenCalledTimes(calls - 1)
      await vi.advanceTimersByTimeAsync(1)
      expect(mocks.listComponents).toHaveBeenCalledTimes(calls)
    }
    expect(live.definition.value).toBeNull()

    mocks.listComponents.mockResolvedValue([component('topbar')])
    await vi.advanceTimersByTimeAsync(120_000)
    expect(live.definition.value?.chips.map((c) => c.id)).toEqual(['a'])
    await vi.advanceTimersByTimeAsync(600_000)
    expect(mocks.listComponents).toHaveBeenCalledTimes(6)
  })

  it('tries a failed load again at once when the browser is back online or the tab shows again', async () => {
    vi.useFakeTimers()
    mocks.listComponents.mockRejectedValue(failure)
    live.register()
    await expect(live.loadDefinition()).rejects.toBe(failure)
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(mocks.listComponents).toHaveBeenCalledTimes(2)

    mocks.listComponents.mockResolvedValue([])
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(mocks.listComponents).toHaveBeenCalledTimes(3)
    expect(live.definition.value).not.toBeNull()
  })

  it('stops trying once no bar is mounted', async () => {
    vi.useFakeTimers()
    mocks.listComponents.mockRejectedValue(failure)
    const id = live.register()
    await expect(live.loadDefinition()).rejects.toBe(failure)
    live.release(id)
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(600_000)
    expect(mocks.listComponents).toHaveBeenCalledTimes(1)
  })

  it('takes an answer that is not a list for a failed load, and does not keep it', async () => {
    vi.useFakeTimers()
    mocks.listComponents.mockResolvedValueOnce({ uid: 'topbar' })
    live.register()
    await expect(live.loadDefinition()).rejects.toBeInstanceOf(TypeError)
    expect(live.definition.value).toBeNull()

    mocks.listComponents.mockResolvedValue([component('topbar')])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(mocks.listComponents).toHaveBeenCalledTimes(2)
    await live.loadDefinition()
    expect(mocks.listComponents).toHaveBeenCalledTimes(2)
    expect(live.definition.value?.chips.map((c) => c.id)).toEqual(['a'])
  })
})

describe('the semantic model', () => {
  it('keeps following the model when the component that first needed it is gone', async () => {
    const first = live.register()
    const scope = effectScope()
    scope.run(() => live.update(first, { names: [], semantic: true, groups: [] }))
    const second = live.register()
    live.update(second, { names: [], semantic: true, groups: [] })
    scope.stop()
    live.release(first)

    mocks.model!.equipment = [{}, {}]
    await nextTick()
    expect(live.semanticEntries.value).toHaveLength(2)
  })
})

describe('Group members', () => {
  it('counts an Item in two subgroups once, and leaves out empty subgroups', async () => {
    mocks.getItemByName.mockResolvedValue(
      groupItem('All', [groupItem('Up', [item('A'), item('B')]), groupItem('Down', [item('B'), item('C')]), groupItem('Empty', [])])
    )
    live.update(live.register(), { names: [], semantic: false, groups: ['All'] })
    await flushPromises()
    expect(live.groupMembers('All')).toEqual(['A', 'B', 'C'])
  })

  it('does not take a failed read for an empty Group, and asks again no sooner than a minute later', async () => {
    vi.useFakeTimers()
    mocks.getItemByName.mockRejectedValueOnce(failure)
    mocks.getItemByName.mockResolvedValueOnce(groupItem('Other', [item('O')]))
    const id = live.register()
    live.update(id, { names: [], semantic: false, groups: ['All', 'Other'] })
    await vi.advanceTimersByTimeAsync(0)
    expect(live.groupMembers('All')).toBeUndefined()
    expect(mocks.getItemByName).toHaveBeenCalledTimes(2)

    mocks.getItemByName.mockResolvedValue(groupItem('All', [item('A')]))
    live.update(id, { names: ['X'], semantic: false, groups: ['All', 'Other'] })
    await vi.advanceTimersByTimeAsync(59_000)
    live.update(id, { names: ['Y'], semantic: false, groups: ['All', 'Other'] })
    expect(mocks.getItemByName).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(1_000)
    live.update(id, { names: ['X'], semantic: false, groups: ['All', 'Other'] })
    await vi.advanceTimersByTimeAsync(0)
    expect(live.groupMembers('All')).toEqual(['A'])
  })

  it('reads the members again for a new bar only once they are a minute old, showing the old ones meanwhile', async () => {
    vi.useFakeTimers()
    mocks.getItemByName.mockResolvedValue(groupItem('All', [item('A')]))
    live.update(live.register(), { names: [], semantic: false, groups: ['All'] })
    await vi.advanceTimersByTimeAsync(0)
    live.update(live.register(), { names: [], semantic: false, groups: ['All'] })
    await vi.advanceTimersByTimeAsync(0)
    expect(mocks.getItemByName).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(60_000)
    mocks.getItemByName.mockResolvedValue(groupItem('All', [item('A'), item('B')]))
    live.update(live.register(), { names: [], semantic: false, groups: ['All'] })
    expect(mocks.getItemByName).toHaveBeenCalledTimes(2)
    expect(live.groupMembers('All')).toEqual(['A'])
    await vi.advanceTimersByTimeAsync(0)
    expect(live.groupMembers('All')).toEqual(['A', 'B'])
  })

  it('opens no stream, tracks nothing and reads no Group for a bar that needs nothing, and starts them once it does', async () => {
    mocks.getItemByName.mockResolvedValue(groupItem('G', [item('M')]))
    const id = live.register()
    live.update(id, { names: [], semantic: false, groups: [] })
    await flushPromises()
    expect(mocks.connectStateTracker).not.toHaveBeenCalled()
    expect(mocks.updateTracking).not.toHaveBeenCalled()
    expect(mocks.getItemByName).not.toHaveBeenCalled()

    live.update(id, { names: ['A'], semantic: false, groups: ['G'] })
    await flushPromises()
    expect(mocks.connectStateTracker).toHaveBeenCalledOnce()
    expect(mocks.getItemByName).toHaveBeenCalledWith({ itemName: 'G', recursive: true })
    stream().ready('c1')
    expect(mocks.updateTracking).toHaveBeenCalledWith({ connectionId: 'c1', body: ['A'] })

    live.update(id, { names: [], semantic: false, groups: [] })
    expect(mocks.close).toHaveBeenCalledOnce()
  })

  it('does not read the Groups again for a bar that shows nothing', async () => {
    vi.useFakeTimers()
    mocks.getItemByName.mockResolvedValue(groupItem('All', [item('A')]))
    live.update(live.register(), { names: [], semantic: false, groups: ['All'] })
    await vi.advanceTimersByTimeAsync(0)
    live.update(live.register(), { names: [], semantic: false, groups: [] })
    await vi.advanceTimersByTimeAsync(0)
    expect(mocks.getItemByName).toHaveBeenCalledTimes(1)
  })

  it('reads the members again at once after a save or a reset', async () => {
    mocks.getItemByName.mockResolvedValue(groupItem('All', [item('A')]))
    live.update(live.register(), { names: [], semantic: false, groups: ['All'] })
    await flushPromises()

    mocks.getItemByName.mockResolvedValue(groupItem('All', [item('A'), item('B')]))
    await live.saveDefinition({ chips: [] }, component('topbar') as never, true)
    await flushPromises()
    expect(mocks.getItemByName).toHaveBeenCalledTimes(2)
    expect(live.groupMembers('All')).toEqual(['A', 'B'])

    await live.removeDefinition()
    await flushPromises()
    expect(mocks.getItemByName).toHaveBeenCalledTimes(3)
  })
})

describe('the state stream', () => {
  it('sends the list again by itself when setting it failed, waiting longer each time', async () => {
    vi.useFakeTimers()
    mocks.updateTracking.mockRejectedValue(failure)
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    stream().ready('c1')
    await vi.advanceTimersByTimeAsync(0)
    expect(mocks.updateTracking).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(mocks.updateTracking).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(59_000)
    expect(mocks.updateTracking).toHaveBeenCalledTimes(2)

    mocks.updateTracking.mockResolvedValue(undefined)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(mocks.updateTracking).toHaveBeenCalledTimes(3)
    expect(mocks.updateTracking).toHaveBeenLastCalledWith({ connectionId: 'c1', body: ['A'] })
    await vi.advanceTimersByTimeAsync(600_000)
    expect(mocks.updateTracking).toHaveBeenCalledTimes(3)
  })

  it('opens a new stream when the old one has not come back after an error', () => {
    vi.useFakeTimers()
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    stream().ready('c1')
    stream().error()
    vi.advanceTimersByTime(29_000)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1_000)
    expect(mocks.close).toHaveBeenCalledTimes(1)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(2)
  })

  it('waits twice as long before each new stream, up to 5 minutes, and starts over after a healthy one', () => {
    vi.useFakeTimers()
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    let streams = 1
    for (const wait of [30_000, 60_000, 120_000, 240_000, 300_000, 300_000]) {
      stream(streams - 1).error()
      vi.advanceTimersByTime(wait - 1)
      expect(mocks.connectStateTracker).toHaveBeenCalledTimes(streams)
      vi.advanceTimersByTime(1)
      expect(mocks.connectStateTracker).toHaveBeenCalledTimes(++streams)
    }
    stream(streams - 1).ready('c1')
    stream(streams - 1).error()
    vi.advanceTimersByTime(30_000)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(streams + 1)
  })

  it('opens no new stream after the server refused the login, as the stream itself stopped', () => {
    vi.useFakeTimers()
    mocks.connectStateTracker.mockImplementation(() => ({ reconnectTimeout: null, currentEventSource: { readyState: 2 } }))
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    stream().error()
    vi.advanceTimersByTime(30_000)
    stream().error()
    vi.advanceTimersByTime(3_600_000)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(1)
    expect(mocks.close).not.toHaveBeenCalled()
  })

  it('waits for the next run after seeing the stream closed once, and takes it as refused only when it is still closed', () => {
    vi.useFakeTimers()
    mocks.connectStateTracker.mockImplementation(() => ({ reconnectTimeout: null, currentEventSource: { readyState: 2 } }))
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    stream().error()
    vi.advanceTimersByTime(30_000)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(30_000)
    vi.advanceTimersByTime(3_600_000)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(1)
    expect(mocks.close).not.toHaveBeenCalled()
  })

  it('opens a new stream on the next run when the closed stream was only waiting for its check of the login', () => {
    vi.useFakeTimers()
    const conn = { reconnectTimeout: null as number | null, currentEventSource: { readyState: 2 } }
    mocks.connectStateTracker.mockImplementationOnce(() => conn).mockImplementation(() => ({}))
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    stream().error()
    vi.advanceTimersByTime(30_000)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(1)
    // the check answered: sse.ts reconnects by itself, but the stream does not come back
    conn.reconnectTimeout = 1
    vi.advanceTimersByTime(30_000)
    expect(mocks.close).toHaveBeenCalledTimes(1)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(2)
  })

  it('still opens a new stream after the wait while the old one keeps reconnecting by itself', () => {
    vi.useFakeTimers()
    mocks.connectStateTracker.mockImplementation(() => ({ reconnectTimeout: 1, currentEventSource: { readyState: 2 } }))
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    stream().error()
    vi.advanceTimersByTime(30_000)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(2)
  })

  it('keeps a stream that came back by itself', () => {
    vi.useFakeTimers()
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    stream().error()
    stream().ready('c2')
    vi.advanceTimersByTime(60_000)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(1)
    expect(mocks.updateTracking).toHaveBeenLastCalledWith({ connectionId: 'c2', body: ['A'] })
  })

  it('opens a new stream at once when the heartbeats stop', () => {
    live.update(live.register(), { names: ['A'], semantic: false, groups: [] })
    stream().heartbeat(true)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(1)
    stream().heartbeat(false)
    expect(mocks.close).toHaveBeenCalledTimes(1)
    expect(mocks.connectStateTracker).toHaveBeenCalledTimes(2)
  })
})
