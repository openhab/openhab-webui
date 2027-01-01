import { defineStore } from 'pinia'
import { computed, nextTick, ref, shallowReactive } from 'vue'

import sse, { type SSEConnection } from '@/js/openhab/sse'
import * as api from '@/api'

export type TrackedItems = Record<string, ItemState>

export interface ItemState {
  state: string
  displayState?: string
  numericState?: number
  unit?: string
  type: string
  toString: () => string
}

const UndefinedItemState: ItemState = {
  state: '-',
  type: '-',
  toString() {
    return JSON.stringify(this)
  }
}

const PendingItemsProcessingInterval = 100

const INVALID_PROPS = new Set(['undefined', 'null', 'constructor', 'getters', 'effect', 'toJSON', 'toString', '_vm', '_keys', '__ob__'])

// Keep in sync with ItemUtil.isValidItemName of openHAB Core
const ITEM_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

/**
 * Check whether a property is accessed by JavaScript or Vue internals instead of being meant as an Item name.
 *
 * @param prop the prop name
 */
function isInternalProp(prop: string | symbol): boolean {
  return typeof prop === 'symbol' || prop.startsWith('__v') || INVALID_PROPS.has(prop)
}

/**
 * Check whether a property is trackable, i.e. a valid Item name.
 *
 * @param prop the prop name
 */
export function isTrackableProp(prop: unknown): boolean {
  return typeof prop === 'string' && !isInternalProp(prop) && ITEM_NAME_PATTERN.test(prop)
}

export const useStatesStore = defineStore('states', () => {
  const itemStates = shallowReactive<Map<string, ItemState>>(new Map())
  const pendingNewItems = new Set<string>()
  let processingIntervalId: number | null = null

  function ensureItemTracking(itemName: string): ItemState {
    if (!isTrackableProp(itemName)) return UndefinedItemState

    const itemState = itemStates.get(itemName)
    if (!isItemTracked(itemName)) {
      pendingNewItems.add(itemName)

      // Start processing interval if not already running
      if (processingIntervalId === null) {
        processingIntervalId = setInterval(() => {
          processPendingItems()
        }, PendingItemsProcessingInterval)
      }
    }

    return itemState ?? UndefinedItemState
  }

  /* global ProxyHandler:readonly */
  const handler: ProxyHandler<TrackedItems> = {
    get(obj: TrackedItems, prop: string | symbol): ItemState {
      /* oxlint-disable typescript/no-unsafe-return, typescript/no-unsafe-member-access */
      if (prop === '_keys') return Array.from(itemStates.keys()) as any
      if (prop === '__ob__') return (obj as any).__ob__
      if (prop === 'toString') return (() => '[object TrackedItems]') as any

      if (isInternalProp(prop)) return {} as any
      /* oxlint-enable typescript/no-unsafe-return, typescript/no-unsafe-member-access */

      const itemName = prop as string
      return ensureItemTracking(itemName)
    },
    set(_target: TrackedItems, prop: string | symbol, value: string, _receiver: TrackedItems): boolean {
      setItemState(prop.toString(), { state: value, type: '-' })
      return true
    }
  }

  const trackedItems = new Proxy({}, handler)
  const trackingList = ref<Array<string>>([])
  // asked for every state that is read
  const trackedNames = computed(() => new Set(trackingList.value))
  let trackerConnectionId: string | null = null
  let trackerEventSource: SSEConnection | null = null
  let pendingTrackingListUpdate: boolean = false
  const keepConnectionOpen = ref<boolean>(false)
  const sseConnected = ref<boolean>(false)
  const ready = ref<boolean>(false)

  function startTrackingStates() {
    console.debug('Start tracking states')
    if (keepConnectionOpen.value && trackerEventSource) return
    clearTrackingList()
    if (trackerEventSource) {
      console.debug('Closing existing state tracker connection')
      sse.close(trackerEventSource)
      clearStateTracker()
    }
    const eventSource = sse.connectStateTracker(
      '/rest/events/states',
      (connectionId) => {
        // only one state tracker at any given time!
        trackerConnectionId = connectionId
        console.debug(`Setting initial tracking list (${trackingList.value.length} tracked Items): `, trackingList.value)
        api.updateItemListForStateUpdates({ connectionId, body: trackingList.value }).catch((e) => {
          console.error('Failed to set initial tracking list for state tracker', e)
        })
        sseConnected.value = true
        ready.value = true
      },
      (updates: Record<string, ItemState>) => {
        for (const [key, value] of Object.entries(updates)) {
          setItemState(key, value)
        }
      },
      () => {
        sseConnected.value = false
      },
      (healthy: boolean) => {
        sseConnected.value = healthy
      }
    )
    trackerEventSource = eventSource
  }

  function stopTrackingStates() {
    console.debug('Stop tracking states')
    if (keepConnectionOpen.value) return
    clearTrackingList()
    if (trackerEventSource) {
      sse.close(trackerEventSource)
    }
    clearStateTracker()
  }

  async function sendCommand(itemName: string, command: string, updateState: boolean = false): Promise<any> {
    if (updateState) {
      const currentState = itemStates.get(itemName)
      const newState: ItemState = currentState ? { ...currentState, state: command } : { state: command, type: '-' }
      setItemState(itemName, newState)
    }
    // sendItemCommand supports either json/plain text, need to override default json
    return api
      .sendItemCommand(
        { itemName, body: command, 'X-OpenHAB-Source': 'org.openhab.ui' },
        { headers: { 'Content-Type': 'text/plain' }, bodySerializer: null }
      )
      .catch((e) => {
        console.error(`Failed to send command '${command}' to item '${itemName}'`, e)
        throw e // rethrow to allow subscribing to command failures
      })
  }

  function isItemTracked(itemName: string) {
    return trackedNames.value.has(itemName)
  }

  function addToTrackingList(itemName: string) {
    trackingList.value.push(itemName)
  }

  /**
   * Processes pending to be added items to the tracking list.
   * This function is invoked by an interval to process pending Items in batches.
   *
   * When an Item state of an item is requested and not available, the Item needs to be added to the tracking list.
   * This is done in batches because every modification of the tracking list triggers a lot of reactivity,
   * causing major performance issues when many items are requested in a short time frame.
   */
  function processPendingItems() {
    if (pendingNewItems.size === 0) {
      if (processingIntervalId !== null) {
        clearInterval(processingIntervalId)
        processingIntervalId = null
      }
      return
    }

    // use Set to allow O(1) lookup for tracking list, Set creation takes O(n) time
    // overall reduction from O(n * m) (m times O(n) array lookup) to O(n + m) (O(n) Set creation + m times O(1) lookup)
    const trackedItems = new Set(trackingList.value)
    for (const itemName of pendingNewItems) {
      if (!trackedItems.has(itemName)) addToTrackingList(itemName)
    }

    pendingNewItems.clear()
    updateTrackingList()
  }

  function clearTrackingList() {
    trackingList.value = []
  }

  function clearStateTracker() {
    trackingList.value = []
    trackerConnectionId = null
    trackerEventSource = null
    if (processingIntervalId !== null) {
      clearInterval(processingIntervalId)
      processingIntervalId = null
    }
    pendingNewItems.clear()
  }

  function updateTrackingList() {
    if (!trackerConnectionId || pendingTrackingListUpdate) {
      return
    }

    pendingTrackingListUpdate = true
    void nextTick(() => {
      pendingTrackingListUpdate = false
      if (!trackerConnectionId) {
        return
      }
      const trackingListJson = JSON.stringify(trackingList.value)
      console.debug(`Updating tracking list (${trackingList.value.length} tracked Items): `, trackingList.value)

      api.updateItemListForStateUpdates({ connectionId: trackerConnectionId, body: trackingList.value }).catch((e) => {
        console.error('Failed to update tracking list for state tracker', e)
      })
    })
  }

  function getTrackedItem(itemName: string): ItemState {
    return ensureItemTracking(itemName)
  }

  function setItemState(itemName: string, itemState: ItemState) {
    if (!Object.prototype.hasOwnProperty.call(itemState, 'toString')) {
      Object.defineProperty(itemState, 'toString', {
        value: function () {
          return JSON.stringify(this)
        },
        enumerable: false, // Hides it from Object.keys and iterations
        configurable: false, // Prevent changing its type or deleting it
        writable: false
      })
    }
    itemStates.set(itemName, itemState)
    return true
  }

  return {
    trackedItems,
    itemStates,
    keepConnectionOpen,
    sseConnected,
    ready,

    startTrackingStates,
    stopTrackingStates,
    setItemState,
    isItemTracked,
    getTrackedItem,
    addToTrackingList,
    updateTrackingList,
    sendCommand
  }
})
