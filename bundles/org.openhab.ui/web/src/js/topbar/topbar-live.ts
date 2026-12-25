import { computed, effectScope, reactive, shallowRef, watch, type EffectScope } from 'vue'

import { f7 } from 'framework7-vue'

import * as api from '@/api'
import oh from '@/js/openhab'
import type { SSEConnection } from '@/js/openhab/sse'
import { useModelStore } from '@/js/stores/useModelStore'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useStatesStore, type ItemState } from '@/js/stores/useStatesStore'

import { bestCard, buildEntries, type HouseEntry, type HouseKind, type HouseModel } from './house-status'
import { definitionFromComponent, defaultDefinition, TOPBAR_NAMESPACE, TOPBAR_UID, type TopBarDefinition } from './topbar-config'

/** The sheet the bar opens: the Items behind one chip, or every chip when the bar was too narrow for them. */
export interface SheetRow {
  id: string
  icon: string
  color: string | undefined
  title: string
  value: string
  /** Opens the chip's own tap action; a popover is anchored to the chip in the bar, else to what opened the sheet. */
  open: () => void
}

export const barSheet = reactive<{
  mode: 'none' | 'overview' | 'items'
  title: string
  overview: SheetRow[]
  /** The Items listed. */
  names: string[]
}>({ mode: 'none', title: '', overview: [], names: [] })

/** A card of the Home page to open once its tab shows; `n` changes with every request. */
import { cardRequest } from './card-request'

export { cardRequest }

// the definition on the server, loaded once per page load and again after a save
const stored = shallowRef<TopBarDefinition | null>(null)
// a component is stored, also one that does not parse
const present = shallowRef(false)
const loaded = shallowRef(false)
let loading: Promise<void> | null = null

/** The bar as stored; the defaults while nothing is stored, or null before it is known. */
export const definition = computed<TopBarDefinition | null>(() => (loaded.value ? (stored.value ?? defaultDefinition()) : null))

export async function loadDefinition(force = false): Promise<void> {
  // the endpoints are known once the app has started; a site without the UI endpoint has nowhere to store a bar
  if (!useRuntimeStore().apiEndpoint('ui')) return
  if (!loading || force) {
    // the list of the namespace is empty while nothing is stored, where the component itself would answer 404
    const attempt: Promise<void> = api
      .getRegisteredUiComponentsInNamespace({ namespace: TOPBAR_NAMESPACE })
      .then((components) => {
        if (!Array.isArray(components)) throw new TypeError('The list of stored bars is not a list')
        const component = components.find((c) => c.uid === TOPBAR_UID)
        present.value = !!component
        stored.value = definitionFromComponent(component)
        loaded.value = true
        stopLoadRetry()
      })
      .catch((e: unknown) => {
        // not known is not the same as nothing stored: no bar until a later load gets an answer
        if (loading === attempt) {
          loading = null
          scheduleLoadRetry()
        }
        throw e
      })
    loading = attempt
  }
  await loading
}

// the delays between tries while the stored bar cannot be read; the last one repeats
const LOAD_RETRY_MS = [5_000, 30_000, 120_000]
let loadRetry: ReturnType<typeof setTimeout> | null = null
let loadFailures = 0

function retryLoadNow(): void {
  if (loadRetry) clearTimeout(loadRetry)
  loadRetry = null
  loadDefinition().catch((e: unknown) => console.debug('Top bar: still could not read the stored bar', e))
}

function retryLoadWhenVisible(): void {
  if (document.visibilityState === 'visible') retryLoadNow()
}

function scheduleLoadRetry(): void {
  if (!consumers.size || loaded.value) return
  if (loadRetry) clearTimeout(loadRetry)
  loadRetry = setTimeout(retryLoadNow, LOAD_RETRY_MS[Math.min(loadFailures, LOAD_RETRY_MS.length - 1)])
  loadFailures++
  window.addEventListener('online', retryLoadNow)
  document.addEventListener('visibilitychange', retryLoadWhenVisible)
}

function stopLoadRetry(): void {
  if (loadRetry) clearTimeout(loadRetry)
  loadRetry = null
  loadFailures = 0
  window.removeEventListener('online', retryLoadNow)
  document.removeEventListener('visibilitychange', retryLoadWhenVisible)
}

export async function saveDefinition(next: TopBarDefinition, component: api.RootUiComponent, exists: boolean): Promise<void> {
  if (exists) await api.updateUiComponentInNamespace({ namespace: TOPBAR_NAMESPACE, componentUID: TOPBAR_UID, rootUiComponent: component })
  else await api.addUiComponentToNamespace({ namespace: TOPBAR_NAMESPACE, rootUiComponent: component })
  stored.value = next
  present.value = true
  readGroupsAgain()
}

export async function removeDefinition(): Promise<void> {
  await api.removeUiComponentFromNamespace({ namespace: TOPBAR_NAMESPACE, componentUID: TOPBAR_UID })
  stored.value = null
  present.value = false
  readGroupsAgain()
}

/** Whether a definition is stored on the server, as opposed to the defaults standing in. */
export const hasStoredDefinition = computed(() => present.value)

// ---- the Items the bars need ----

interface Consumer {
  names: string[]
  semantic: boolean
  groups: string[]
}

const consumers = new Map<number, Consumer>()
let nextConsumer = 1
const entries = shallowRef<HouseEntry[]>([])
const members = reactive<Record<string, string[] | undefined>>({})
// when each Group was last read, also in vain; an older one is read again and shows what it had until then
const groupReadAt = new Map<string, number>()
const GROUP_FRESH_MS = 60_000
const loadingGroups = new Set<string>()
let modelScope: EffectScope | null = null

let connection: SSEConnection | null = null
let connectionId: string | null = null
let tracked = ''
let reopenTimer: ReturnType<typeof setTimeout> | null = null
let pushTimer: ReturnType<typeof setTimeout> | null = null
// the stream's own reconnects may not be enough; the delay doubles until a stream or a list gets through
const RETRY_FIRST_MS = 30_000
const RETRY_MAX_MS = 300_000
let reopenDelay = RETRY_FIRST_MS
let pushDelay = RETRY_FIRST_MS
// the server refused the login, and sse.ts has closed the stream for good
let refused = false
// a closed source without a reconnect seen by the last timer run; sse.ts is in that state while its probe of the login runs
let closedSource: EventSource | null = null

function pushNames(): void {
  if (!connectionId) return
  const names = [...new Set([...consumers.values()].flatMap((c) => c.names))].sort()
  const key = names.join(',')
  if (key === tracked) return
  tracked = key
  const id = connectionId
  api.updateItemListForStateUpdates({ connectionId: id, body: names }).then(
    () => {
      pushDelay = RETRY_FIRST_MS
    },
    (e: unknown) => {
      console.warn('Top bar: could not set the Items to track', e)
      if (tracked !== key || connectionId !== id) return
      tracked = ''
      pushTimer ??= setTimeout(() => {
        pushTimer = null
        pushNames()
      }, pushDelay)
      pushDelay = Math.min(pushDelay * 2, RETRY_MAX_MS)
    }
  )
}

function reopenUnlessRefused(): void {
  reopenTimer = null
  // after a 401 to its probe, sse.ts closes the source and schedules no reconnect
  const source = connection && !connection.reconnectTimeout ? connection.currentEventSource : null
  if (source?.readyState === 2) {
    if (source === closedSource) {
      refused = true
      return
    }
    closedSource = source
    reopenTimer = setTimeout(reopenUnlessRefused, reopenDelay)
    return
  }
  closedSource = null
  reopenDelay = Math.min(reopenDelay * 2, RETRY_MAX_MS)
  reopen()
}

function reopen(): void {
  disconnect()
  sync()
}

function connect(): void {
  if (connection) return
  connection = oh.sse.connectStateTracker(
    '/rest/events/states',
    (id: string) => {
      if (reopenTimer) clearTimeout(reopenTimer)
      reopenTimer = null
      reopenDelay = RETRY_FIRST_MS
      refused = false
      closedSource = null
      connectionId = id
      tracked = ''
      pushNames()
    },
    (updates: Record<string, ItemState>) => {
      const states = useStatesStore()
      for (const [name, state] of Object.entries(updates)) states.setItemState(name, state)
    },
    () => {
      // the server forgets the id with the stream; a new one comes with the next `ready`
      connectionId = null
      tracked = ''
      if (!refused) reopenTimer ??= setTimeout(reopenUnlessRefused, reopenDelay)
    },
    (alive: boolean) => {
      // a stream without heartbeats is dead, but it does not fail by itself
      if (!alive) reopen()
    }
  )
}

function disconnect(): void {
  if (connection) oh.sse.close(connection)
  if (reopenTimer) clearTimeout(reopenTimer)
  reopenTimer = null
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = null
  refused = false
  closedSource = null
  connection = null
  connectionId = null
  tracked = ''
}

function modelOf(store: ReturnType<typeof useModelStore>): HouseModel {
  return {
    equipment: store.equipment.flatMap((card) => card.equipment),
    locations: store.locations.map((card) => card.item),
    properties: store.properties.flatMap((card) => card.points)
  }
}

function sync(): void {
  const needSemantic = [...consumers.values()].some((c) => c.semantic)
  if (needSemantic && !modelScope) {
    const model = useModelStore()
    // detached, or the component whose setup got here first would stop it when it goes
    modelScope = effectScope(true)
    modelScope.run(() =>
      watch(
        () => [model.ready, model.equipment, model.locations, model.properties],
        () => {
          entries.value = model.ready ? buildEntries(modelOf(model)) : []
        },
        { immediate: true }
      )
    )
  } else if (!needSemantic && modelScope) {
    modelScope.stop()
    modelScope = null
    entries.value = []
  }
  for (const group of new Set([...consumers.values()].flatMap((c) => c.groups))) void loadMembers(group)
  if ([...consumers.values()].some((c) => c.names.length)) {
    connect()
    pushNames()
  } else {
    disconnect()
  }
}

function leaves(item: api.EnrichedGroupItem | undefined, out = new Set<string>()): Set<string> {
  for (const m of item?.members ?? []) {
    if (m.type !== 'Group') out.add(m.name)
    else if ((m as api.EnrichedGroupItem).members?.length) leaves(m, out)
  }
  return out
}

async function loadMembers(group: string): Promise<void> {
  if (!group || loadingGroups.has(group)) return
  const readAt = groupReadAt.get(group)
  if (readAt !== undefined && Date.now() - readAt < GROUP_FRESH_MS) return
  loadingGroups.add(group)
  try {
    const item = await api.getItemByName({ itemName: group, recursive: true })
    members[group] = [...leaves(item)]
  } catch (e) {
    // no sync from here, or a Group that keeps failing is asked for in a loop
    console.warn(`Top bar: could not read the members of ${group}`, e)
    return
  } finally {
    loadingGroups.delete(group)
    groupReadAt.set(group, Date.now())
  }
  sync()
}

function readGroupsAgain(): void {
  groupReadAt.clear()
  sync()
}

export const semanticEntries = computed(() => entries.value)
export const groupMembers = (group: string): string[] | undefined => members[group]

/**
 * Registers a bar that needs these Items and, maybe, the semantic model; call again when they change. Each bar has its own entry,
 * and the one tracker reads the union. Returns the id to pass to `release`.
 */
export function register(): number {
  const id = nextConsumer++
  consumers.set(id, { names: [], semantic: false, groups: [] })
  return id
}

export function update(id: number, need: Consumer): void {
  if (!consumers.has(id)) return
  consumers.set(id, need)
  sync()
}

export function release(id: number): void {
  consumers.delete(id)
  if (!consumers.size) stopLoadRetry()
  sync()
}

/** Opens the sheet with these Items. */
export function showItems(title: string, names: string[]): void {
  barSheet.mode = 'items'
  barSheet.title = title
  barSheet.names = names
}

/**
 * Opens the group of a semantic chip the way Home shows it: the equipment or property card that holds most of its items.
 * A kind no card shows falls back to the sheet.
 */
export function openHouseKind(active: readonly HouseEntry[], all: readonly HouseEntry[], title: string): void {
  const card = bestCard(active.length ? active : all)
  if (!card) {
    showItems(
      title,
      (active.length ? active : all).map((e) => e.node.name)
    )
    return
  }
  cardRequest.tab = card.tab
  cardRequest.key = card.key
  cardRequest.n++
  barSheet.mode = 'none'
  f7.views.main.router.navigate(`/${card.tab}/`)
}
