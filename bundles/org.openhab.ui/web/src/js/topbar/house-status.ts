import { isLightOn, isOnOrOpen } from '@/components/cards/glance/badge-states'
import { isChildOf } from '@/components/cards/glance/glance-helpers'

export type HouseKind =
  | 'lights'
  | 'plugs'
  | 'windows'
  | 'doors'
  | 'garagedoors'
  | 'gates'
  | 'locks'
  | 'airco'
  | 'heating'
  | 'battery'
  | 'alarms'

export interface HouseKindInfo {
  id: HouseKind
  icon: string
  tone: string
}

/** Display order of the chips. */
export const HOUSE_KINDS: HouseKindInfo[] = [
  { id: 'lights', icon: 'lightbulb_fill', tone: 'yellow' },
  { id: 'plugs', icon: 'power', tone: 'orange' },
  { id: 'windows', icon: 'square_split_2x2', tone: 'blue' },
  { id: 'doors', icon: 'square_arrow_right', tone: 'green' },
  { id: 'garagedoors', icon: 'car_fill', tone: 'green' },
  { id: 'gates', icon: 'rectangle_split_3x1', tone: 'green' },
  { id: 'locks', icon: 'lock_open_fill', tone: 'red' },
  { id: 'airco', icon: 'snow', tone: 'teal' },
  { id: 'heating', icon: 'flame_fill', tone: 'deeporange' },
  { id: 'battery', icon: 'battery_25', tone: 'red' },
  { id: 'alarms', icon: 'exclamationmark_triangle_fill', tone: 'red' }
]

export interface HouseNode {
  name: string
  label?: string
  type?: string
  metadata?: { semantics?: { value?: string; config?: { relatesTo?: string } } }
  points?: readonly HouseNode[]
  equipment?: readonly HouseNode[]
  modelPath?: readonly HouseNode[]
}

export interface HouseModel {
  equipment: readonly HouseNode[]
  locations: readonly HouseNode[]
  properties: readonly HouseNode[]
}

export interface HouseEntry {
  id: string
  kind: HouseKind
  label: string
  /** Every Item whose state decides the entry. */
  names: string[]
  /** The Home tab whose card shows the entry, and the key of that card; empty when no card does. */
  cardTab: 'equipment' | 'properties' | ''
  cardKey: string
}

const sem = (n: HouseNode): string => n.metadata?.semantics?.value ?? ''
const rel = (n: HouseNode): string => n.metadata?.semantics?.config?.relatesTo ?? ''
const isPoint = (n: HouseNode): boolean => sem(n).startsWith('Point')
const isControlOrStatus = (n: HouseNode): boolean => isChildOf(sem(n), 'Point_Control') || isChildOf(sem(n), 'Point_Status')
const relates = (n: HouseNode, property: string): boolean => isChildOf(rel(n), property)
const baseType = (n: HouseNode): string => (n.type ?? '').split(':')[0]

/** The points of the equipment and of its sub-equipment, at any depth. */
function allPoints(equipment: HouseNode): HouseNode[] {
  return [...(equipment.points ?? []), ...(equipment.equipment ?? []).flatMap(allPoints)]
}

const SWITCH_TYPES = ['Switch', 'Dimmer', 'Color']
const OPEN_TYPES = ['Contact', 'Switch']

interface EquipmentRule {
  kind: HouseKind
  equipment: string[]
  /** Match subclasses of the equipment class as well. */
  partial: boolean
  /** Points relating to the first of these properties that has any decide the equipment. */
  properties: string[]
  types: string[]
  /** Something that opens: its lock is counted as a lock, never as the door or window being open. */
  opening?: boolean
  /** A lock: its door sensor is counted as a door, never as the lock, and its switch decides nothing. */
  lock?: boolean
}

const EQUIPMENT_RULES: EquipmentRule[] = [
  {
    kind: 'windows',
    equipment: ['Equipment_Window'],
    partial: false,
    properties: ['Property_Opening', 'Property_Tilt'],
    types: OPEN_TYPES,
    opening: true
  },
  {
    kind: 'doors',
    equipment: [
      'Equipment_Door',
      'Equipment_Door_FrontDoor',
      'Equipment_Door_BackDoor',
      'Equipment_Door_InnerDoor',
      'Equipment_Door_CellarDoor',
      'Equipment_Door_SideDoor'
    ],
    partial: false,
    properties: ['Property_Opening'],
    types: OPEN_TYPES,
    opening: true
  },
  {
    kind: 'garagedoors',
    equipment: ['Equipment_Door_GarageDoor'],
    partial: false,
    properties: ['Property_Opening'],
    types: OPEN_TYPES,
    opening: true
  },
  {
    kind: 'gates',
    equipment: ['Equipment_Door_Gate'],
    partial: false,
    properties: ['Property_Opening'],
    types: OPEN_TYPES,
    opening: true
  },
  {
    kind: 'locks',
    equipment: ['Equipment_Lock'],
    partial: false,
    properties: ['Property_Opening_LockState', 'Property_Opening'],
    types: ['Contact', 'String', 'Switch'],
    lock: true
  },
  {
    kind: 'plugs',
    equipment: ['Equipment_PowerOutlet'],
    partial: true,
    // a plug that switches a lamp relates its switch to the light
    properties: ['Property_Power', 'Property_Enabled', 'Property_Light'],
    types: SWITCH_TYPES
  },
  {
    kind: 'airco',
    equipment: ['Equipment_HVAC_AirConditioner'],
    partial: true,
    properties: ['Property_Power', 'Property_Airconditioning', 'Property_Enabled', 'Property_Mode'],
    types: SWITCH_TYPES
  },
  {
    kind: 'heating',
    equipment: [
      'Equipment_HVAC_Boiler',
      'Equipment_HVAC_FloorHeating',
      'Equipment_HVAC_Furnace',
      'Equipment_HVAC_HeatPump',
      'Equipment_HVAC_RadiatorControl',
      'Equipment_HVAC_Thermostat'
    ],
    partial: true,
    properties: ['Property_Heating', 'Property_Power', 'Property_Enabled', 'Property_Mode'],
    types: SWITCH_TYPES
  }
]

const LIGHT_PROPERTIES = ['Property_Light', 'Property_Color', 'Property_Brightness']

function matchesEquipment(node: HouseNode, rule: EquipmentRule): boolean {
  const value = sem(node)
  return rule.equipment.some((v) => (rule.partial ? isChildOf(value, v) : value === v))
}

const isLock = (n: HouseNode): boolean => isChildOf(sem(n), 'Equipment_Lock')

const isSwitch = (n: HouseNode): boolean => baseType(n) === 'Switch'

/** The open-state tag. On a lock it is the door sensor of a smart lock: it tells whether the door is open, not whether it is locked. */
function isOpenState(point: HouseNode): boolean {
  if (relates(point, 'Property_Opening_LockState')) return false
  return relates(point, 'Property_Opening_OpenState') || !!isChildOf(sem(point), 'Point_Status_OpenState')
}

const doorContactsOf = (lock: HouseNode): HouseNode[] => allPoints(lock).filter((p) => baseType(p) === 'Contact' && isOpenState(p))

/**
 * The points of the equipment and its sub-equipment without those of a lock: of its lock state, or of a lock that is part of it, whose
 * door sensor stays.
 */
function pointsButLock(equipment: HouseNode): HouseNode[] {
  const own = (equipment.points ?? []).filter((p) => !relates(p, 'Property_Opening_LockState'))
  return [...own, ...(equipment.equipment ?? []).flatMap((e) => (isLock(e) ? doorContactsOf(e) : pointsButLock(e)))]
}

function pick(equipment: HouseNode, rule: EquipmentRule): HouseNode[] {
  const { properties, types } = rule
  const typed = (list: HouseNode[]) => list.filter((p) => isPoint(p) && types.includes(baseType(p)))
  const all = typed(allPoints(equipment))
  const points = rule.opening ? typed(pointsButLock(equipment)) : rule.lock ? all.filter((p) => isSwitch(p) || !isOpenState(p)) : all
  // ON is locked for one lock and unlocked for another
  const telling = (list: HouseNode[]) => (rule.lock ? list.filter((p) => !isSwitch(p)) : list)
  for (const property of properties) {
    const hit = telling(points.filter((p) => relates(p, property)))
    if (hit.length) return hit
  }
  // next to a switch that is tagged as the lock, a contact without a tag may well be the door sensor
  if (rule.lock && points.some((p) => properties.some((property) => relates(p, property)))) return []
  // a point that relates to another property, such as a low battery, says nothing about this one
  const free = points.filter((p) => !rel(p))
  if (free.length) {
    if (!rule.lock) return [free[0]]
    const contact = free.find((p) => baseType(p) === 'Contact')
    // any of the texts can be the lock state, another one is the name of the last user
    return contact ? [contact] : telling(free)
  }
  // a door with nothing but its lock says nothing as a door, nor a lock with nothing but its door sensor as a lock
  if (points.length < all.length) return []
  const itself = equipment.type === 'Group' || types.includes(baseType(equipment))
  return itself ? telling([equipment]) : []
}

/** The card of the Home page that lists the anchor: equipment by its class, other Items by the property they relate to. */
function cardOf(anchor: HouseNode): Pick<HouseEntry, 'cardTab' | 'cardKey'> {
  const value = sem(anchor)
  if (value.startsWith('Equipment')) return { cardTab: 'equipment', cardKey: value.substring(value.lastIndexOf('_') + 1) }
  const property = rel(anchor).split('_')[1]
  return property ? { cardTab: 'properties', cardKey: property } : { cardTab: '', cardKey: '' }
}

function makeEntry(kind: HouseKind, anchor: HouseNode, states: HouseNode[]): HouseEntry {
  return {
    ...cardOf(anchor),
    id: `${kind}:${anchor.name}`,
    kind,
    label: anchor.label || anchor.name,
    names: states.map((s) => s.name)
  }
}

const uniqueByName = (nodes: readonly HouseNode[]): HouseNode[] => [...new Map(nodes.map((n) => [n.name, n])).values()]

/** The things in the house the bar can count, found from the semantic model. */
export function buildEntries(model: HouseModel): HouseEntry[] {
  const equipment = uniqueByName(model.equipment)
  const universe = uniqueByName([
    ...equipment.flatMap(allPoints),
    ...model.locations.flatMap((l) => l.points ?? []),
    ...model.properties
  ]).filter(isPoint)
  const entries: HouseEntry[] = []
  const claimed = new Set<string>()
  const claim = (e: HouseNode) => allPoints(e).forEach((p) => claimed.add(p.name))

  for (const rule of EQUIPMENT_RULES) {
    for (const e of equipment) {
      if (!matchesEquipment(e, rule)) continue
      // sub-equipment of the same kind belongs to its parent
      if ((e.modelPath ?? []).some((p) => matchesEquipment(p, rule))) continue
      claim(e)
      const states = pick(e, rule)
      if (states.length) entries.push(makeEntry(rule.kind, e, states))
      // the door sensor of a lock that is part of no door or window is a door of its own
      const inOpening = (e.modelPath ?? []).some((p) => EQUIPMENT_RULES.some((r) => r.opening && matchesEquipment(p, r)))
      const sensors = rule.lock && !inOpening ? doorContactsOf(e).filter(isPoint) : []
      if (sensors.length) entries.push(makeEntry('doors', e, sensors))
    }
  }

  const lightSources = equipment.filter((e) => isChildOf(sem(e), 'Equipment_LightSource'))
  for (const e of lightSources) {
    if ((e.modelPath ?? []).some((p) => isChildOf(sem(p), 'Equipment_LightSource'))) continue
    claim(e)
    const own = allPoints(e).filter((p) => isPoint(p) && isControlOrStatus(p))
    let states = own.filter((p) => LIGHT_PROPERTIES.some((prop) => relates(p, prop)))
    if (!states.length) {
      const first = own.find((p) => baseType(p) === 'Switch') ?? own[0]
      states = first ? [first] : [e]
    }
    entries.push(makeEntry('lights', e, states))
  }

  const standalone = (kind: HouseKind, properties: string[], types: string[]) => {
    const groups = new Map<string, { anchor: HouseNode; states: HouseNode[] }>()
    for (const p of universe) {
      if (claimed.has(p.name) || !isControlOrStatus(p) || !types.includes(baseType(p))) continue
      if (!properties.some((prop) => relates(p, prop))) continue
      const parent = [...(p.modelPath ?? [])].reverse()[0]
      // two points of one piece of equipment are one light, two points on a room are two lights
      const grouped = parent && sem(parent).startsWith('Equipment')
      const key = grouped ? parent.name : p.name
      const group = groups.get(key) ?? { anchor: grouped ? parent : p, states: [] }
      group.states.push(p)
      groups.set(key, group)
    }
    for (const g of groups.values()) entries.push(makeEntry(kind, g.anchor, g.states))
  }
  standalone('lights', LIGHT_PROPERTIES, ['Switch', 'Dimmer', 'Color'])
  standalone('heating', ['Property_Heating'], SWITCH_TYPES)

  for (const p of universe) {
    if (relates(p, 'Property_LowBattery')) entries.push(makeEntry('battery', p, [p]))
    if (isChildOf(sem(p), 'Point_Alarm')) entries.push(makeEntry('alarms', p, [p]))
  }

  return entries
}

/** Whether a state counts for the kind: lit, powered, open, unlocked, low or raised. */
export function isActive(kind: HouseKind, state: string | undefined): boolean {
  if (state === undefined) return false
  switch (kind) {
    case 'lights':
    case 'plugs':
    case 'airco':
    case 'heating':
      return isLightOn(state)
    case 'locks':
      // not ON: a lock can be a Group of switches
      return state === 'OPEN' || state === 'UNLOCKED'
    case 'battery':
      // a low battery Item of type Number reads 1 when low
      return isOnOrOpen(state) || Number.parseFloat(state) > 0
    default:
      return isOnOrOpen(state)
  }
}

export interface HouseSummary {
  /** Entries per kind that count now. */
  active: Record<HouseKind, HouseEntry[]>
}

/** What counts now in the house. */
export function summarize(entries: readonly HouseEntry[], stateOf: (name: string) => string | undefined): HouseSummary {
  const active = Object.fromEntries(HOUSE_KINDS.map((k) => [k.id, [] as HouseEntry[]])) as Record<HouseKind, HouseEntry[]>
  for (const entry of entries) if (entry.names.some((n) => isActive(entry.kind, stateOf(n)))) active[entry.kind].push(entry)
  return { active }
}

export interface HomeCard {
  tab: 'equipment' | 'properties'
  key: string
}

/** The Home card that shows most of the entries, or null when none has a card that `shows`. */
export function bestCard(entries: readonly HouseEntry[], shows: (card: HomeCard) => boolean = () => true): HomeCard | null {
  const counts = new Map<string, number>()
  for (const e of entries)
    if (e.cardTab && shows({ tab: e.cardTab, key: e.cardKey }))
      counts.set(`${e.cardTab}:${e.cardKey}`, (counts.get(`${e.cardTab}:${e.cardKey}`) ?? 0) + 1)
  let best: string | null = null
  for (const [k, n] of counts) if (best === null || n > (counts.get(best) ?? 0)) best = k
  if (best === null) return null
  const at = best.indexOf(':')
  return { tab: best.substring(0, at) as HomeCard['tab'], key: best.substring(at + 1) }
}
