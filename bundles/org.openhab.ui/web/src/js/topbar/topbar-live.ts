import { computed, reactive, shallowRef, watch } from 'vue'

import { f7 } from 'framework7-vue'

import * as api from '@/api'
import oh from '@/js/openhab'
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
  /** Opens the chip's own tap action. */
  open: () => void
}

export const barSheet = reactive<{
  mode: 'none' | 'overview' | 'items'
  title: string
  overview: SheetRow[]
  /** The kind whose active and all lists the sheet offers, for a semantic chip. */
  kind: HouseKind | ''
  /** Names of the Items listed, for any other chip. */
  names: string[]
}>({ mode: 'none', title: '', overview: [], kind: '', names: [] })

/** A card of the Home page to open once its tab shows; `n` changes with every request. */
export const cardRequest = reactive<{ tab: string; key: string; n: number }>({ tab: '', key: '', n: 0 })

// the definition on the server, loaded once per page load and again after a save
const stored = shallowRef<TopBarDefinition | null>(null)
const loaded = shallowRef(false)
let loading: Promise<void> | null = null

/** The bar as stored; the defaults while nothing is stored, or null before it is known. */
export const definition = computed<TopBarDefinition | null>(() => (loaded.value ? (stored.value ?? defaultDefinition()) : null))

export async function loadDefinition(force = false): Promise<void> {
  // the endpoints are known once the app has started; a site without the UI endpoint has nowhere to store a bar
  if (!useRuntimeStore().apiEndpoint('ui')) return
  if (!loading || force) {
    loading = api
      .getUiComponentInNamespace({ namespace: TOPBAR_NAMESPACE, componentUID: TOPBAR_UID })
      .then((component) => {
        stored.value = definitionFromComponent(component)
      })
      .catch(() => {
        // nothing stored yet answers 404: the default bar stands
        stored.value = null
      })
      .finally(() => {
        loaded.value = true
      })
  }
  await loading
}

export async function saveDefinition(next: TopBarDefinition, component: api.RootUiComponent, exists: boolean): Promise<void> {
  if (exists) await api.updateUiComponentInNamespace({ namespace: TOPBAR_NAMESPACE, componentUID: TOPBAR_UID, rootUiComponent: component })
  else await api.addUiComponentToNamespace({ namespace: TOPBAR_NAMESPACE, rootUiComponent: component })
  stored.value = next
}

export async function removeDefinition(): Promise<void> {
  await api.removeUiComponentFromNamespace({ namespace: TOPBAR_NAMESPACE, componentUID: TOPBAR_UID })
  stored.value = null
}

/** Whether a definition is stored on the server, as opposed to the defaults standing in. */
export const hasStoredDefinition = computed(() => stored.value !== null)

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
const deniedNames = reactive(new Set<string>())
const loadingGroups = new Set<string>()
let stopModelWatch: (() => void) | null = null

let connection: unknown = null
let connectionId: string | null = null
let tracked = ''

function pushNames(): void {
  if (!connectionId) return
  const names = [...new Set([...consumers.values()].flatMap((c) => c.names))].sort()
  const key = names.join(',')
  if (key === tracked) return
  tracked = key
  api.updateItemListForStateUpdates({ connectionId, body: names }).catch((e: unknown) => {
    console.warn('Top bar: tracking list refused, probing the Items one by one', e)
    void probe(names)
  })
}

function isRefusal(e: unknown): boolean {
  const status =
    (e as { status?: number; response?: { status?: number } } | undefined)?.status ??
    (e as { response?: { status?: number } })?.response?.status
  return status === 401 || status === 403 || status === 404
}

/** The server refused the whole list: ask for the Items alone to find the ones this viewer may not read. */
async function probe(names: string[]): Promise<void> {
  for (const name of names.slice(0, 200)) {
    try {
      await api.getItemByName({ itemName: name })
    } catch (e) {
      if (isRefusal(e)) deniedNames.add(name)
    }
  }
}

function connect(): void {
  if (connection) return
  connection = oh.sse.connectStateTracker(
    '/rest/events/states',
    (id: string) => {
      connectionId = id
      tracked = ''
      pushNames()
    },
    (updates: Record<string, ItemState>) => {
      const states = useStatesStore()
      for (const [name, state] of Object.entries(updates)) states.setItemState(name, state)
    },
    () => {},
    () => {}
  )
}

function disconnect(): void {
  if (connection) oh.sse.close(connection as never)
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
  if (needSemantic && !stopModelWatch) {
    const model = useModelStore()
    stopModelWatch = watch(
      () => [model.ready, model.equipment, model.locations, model.properties],
      () => {
        entries.value = model.ready ? buildEntries(modelOf(model)) : []
      },
      { immediate: true }
    )
  } else if (!needSemantic && stopModelWatch) {
    stopModelWatch()
    stopModelWatch = null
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

function leaves(item: api.EnrichedGroupItem | undefined, out: string[] = []): string[] {
  for (const m of item?.members ?? []) {
    if (m.type === 'Group' && (m as api.EnrichedGroupItem).members?.length) leaves(m, out)
    else out.push(m.name)
  }
  return out
}

async function loadMembers(group: string): Promise<void> {
  if (!group || group in members || loadingGroups.has(group)) return
  loadingGroups.add(group)
  try {
    const item = await api.getItemByName({ itemName: group, recursive: true })
    members[group] = leaves(item)
  } catch (e) {
    if (isRefusal(e)) deniedNames.add(group)
    members[group] = []
  } finally {
    loadingGroups.delete(group)
    sync()
  }
}

/** Forgets the members of a Group, so that the next look reads them again. */
export function forgetMembers(group?: string): void {
  if (group) delete members[group]
  else for (const key of Object.keys(members)) delete members[key]
}

export const semanticEntries = computed(() => entries.value)
export const isDenied = (name: string): boolean => deniedNames.has(name)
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
  sync()
}

/**
 * Opens the group of a semantic chip the way Home shows it: the equipment or property card that holds most of its items.
 * A kind no card shows falls back to the sheet.
 */
export function openHouseKind(kind: HouseKind, active: readonly HouseEntry[], all: readonly HouseEntry[], title: string): void {
  const card = bestCard(active.length ? active : all)
  if (!card) {
    barSheet.mode = 'items'
    barSheet.kind = kind
    barSheet.title = title
    barSheet.names = []
    return
  }
  cardRequest.tab = card.tab
  cardRequest.key = card.key
  cardRequest.n++
  barSheet.mode = 'none'
  f7.views.main.router.navigate(`/${card.tab}/`)
}
