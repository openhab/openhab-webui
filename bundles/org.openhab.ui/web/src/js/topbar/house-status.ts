import { isLightOn, isOnOrOpen } from '@/components/cards/glance/badge-states'
import { isChildOf } from '@/components/cards/glance/glance-helpers'

import type { AttentionLevel } from './topbar-attention'
import { isUnknown, parseQuantity } from './topbar-eval'

export type HouseCountKind =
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
export type HouseAverageKind = 'temperature' | 'humidity'
export type HouseKind = HouseCountKind | HouseAverageKind

export interface HouseKindInfo {
  id: HouseKind
  icon: string
  tone: string
  average: boolean
}

/** Display order of the chips. */
export const HOUSE_KINDS: HouseKindInfo[] = [
  { id: 'lights', icon: 'lightbulb_fill', tone: 'yellow', average: false },
  { id: 'plugs', icon: 'power', tone: 'orange', average: false },
  { id: 'windows', icon: 'square_split_2x2', tone: 'blue', average: false },
  { id: 'doors', icon: 'square_arrow_right', tone: 'green', average: false },
  { id: 'garagedoors', icon: 'car_fill', tone: 'green', average: false },
  { id: 'gates', icon: 'rectangle_split_3x1', tone: 'green', average: false },
  { id: 'locks', icon: 'lock_open_fill', tone: 'red', average: false },
  { id: 'airco', icon: 'snow', tone: 'teal', average: false },
  { id: 'heating', icon: 'flame_fill', tone: 'deeporange', average: false },
  { id: 'battery', icon: 'battery_25', tone: 'red', average: false },
  { id: 'alarms', icon: 'exclamationmark_triangle_fill', tone: 'red', average: false },
  { id: 'temperature', icon: 'thermometer', tone: 'red', average: true },
  { id: 'humidity', icon: 'drop_fill', tone: 'blue', average: true }
]

/** How soon a preset chip is kept when the bar is narrow: the lower, the sooner. What needs attention first, the readings last. */
export const HOUSE_PRIORITY: Record<HouseKind, number> = {
  alarms: 1,
  doors: 2,
  gates: 3,
  garagedoors: 4,
  locks: 5,
  windows: 6,
  lights: 10,
  heating: 11,
  airco: 12,
  plugs: 13,
  battery: 14,
  temperature: 15,
  humidity: 16
}

/** What a count of this kind means for the house when it is above zero; the kinds not listed are plain information. */
export const HOUSE_ATTENTION: Partial<Record<HouseKind, AttentionLevel>> = {
  alarms: 'alert',
  windows: 'attention',
  doors: 'attention',
  garagedoors: 'attention',
  gates: 'attention',
  locks: 'attention',
  battery: 'attention'
}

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
  /** The Item shown and opened when the entry is tapped. */
  node: HouseNode
  label: string
  room: string
  outdoor: boolean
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

function locationOf(n: HouseNode): HouseNode | undefined {
  return [...(n.modelPath ?? [])].reverse().find((p) => sem(p).startsWith('Location'))
}

const roomOf = (n: HouseNode): string => {
  const loc = locationOf(n)
  return loc ? loc.label || loc.name : ''
}

const isOutdoor = (n: HouseNode): boolean => (n.modelPath ?? []).some((p) => sem(p).startsWith('Location_Outdoor'))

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
}

const EQUIPMENT_RULES: EquipmentRule[] = [
  {
    kind: 'windows',
    equipment: ['Equipment_Window'],
    partial: false,
    properties: ['Property_Opening', 'Property_Tilt'],
    types: OPEN_TYPES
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
    types: OPEN_TYPES
  },
  {
    kind: 'garagedoors',
    equipment: ['Equipment_Door_GarageDoor'],
    partial: false,
    properties: ['Property_Opening'],
    types: OPEN_TYPES
  },
  { kind: 'gates', equipment: ['Equipment_Door_Gate'], partial: false, properties: ['Property_Opening'], types: OPEN_TYPES },
  { kind: 'locks', equipment: ['Equipment_Lock'], partial: false, properties: ['Property_Opening'], types: OPEN_TYPES },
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

/** Equipment that holds a temperature or humidity reading of the air, as opposed to of a boiler or a freezer. */
const AIR_SENSING_EQUIPMENT = /^Equipment_(Sensor|HVAC_Thermostat|HVAC_AirConditioner|HVAC_RadiatorControl)/

function matchesEquipment(node: HouseNode, rule: EquipmentRule): boolean {
  const value = sem(node)
  return rule.equipment.some((v) => (rule.partial ? isChildOf(value, v) : value === v))
}

function pick(equipment: HouseNode, properties: string[], types: string[]): HouseNode[] {
  const points = allPoints(equipment).filter((p) => isPoint(p) && types.includes(baseType(p)))
  for (const property of properties) {
    const hit = points.filter((p) => relates(p, property))
    if (hit.length) return hit
  }
  // a point that relates to another property, such as a low battery, says nothing about this one
  const free = points.find((p) => !rel(p))
  if (free) return [free]
  const itself = equipment.type === 'Group' || types.includes(baseType(equipment))
  return itself ? [equipment] : []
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
    node: states[0],
    label: anchor.label || anchor.name,
    room: roomOf(anchor),
    outdoor: isOutdoor(anchor),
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
      const states = pick(e, rule.properties, rule.types)
      if (states.length) entries.push(makeEntry(rule.kind, e, states))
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
    if (isChildOf(sem(p), 'Point_Measurement')) {
      const kind = relates(p, 'Property_Temperature') ? 'temperature' : relates(p, 'Property_Humidity') ? 'humidity' : null
      if (!kind || !locationOf(p) || isOutdoor(p)) continue
      const owners = (p.modelPath ?? []).filter((m) => sem(m).startsWith('Equipment'))
      if (owners.length && !owners.some((m) => AIR_SENSING_EQUIPMENT.test(sem(m)))) continue
      entries.push(makeEntry(kind, p, [p]))
    }
  }

  return entries
}

/** Whether a state counts for the kind: lit, powered, open, unlocked, low or raised. */
export function isActive(kind: HouseKind, state: string | undefined): boolean {
  if (state === undefined || isUnknown(state)) return false
  switch (kind) {
    case 'lights':
    case 'plugs':
    case 'airco':
    case 'heating':
      return isLightOn(state)
    case 'locks':
      return isOnOrOpen(state) || state === 'UNLOCKED'
    default:
      return isOnOrOpen(state)
  }
}

export type TemperatureUnit = '°C' | '°F'

/** A temperature state in the given unit, whatever its own; a number without a unit is taken as it is. Unreadable or foreign units give null. */
export function temperatureOf(state: string | undefined, unit: TemperatureUnit = '°C'): number | null {
  const q = parseQuantity(state)
  if (!q) return null
  if (q.unit === '' || q.unit === unit) return q.value
  let celsius: number
  if (q.unit === '°C') celsius = q.value
  else if (q.unit === '°F') celsius = ((q.value - 32) * 5) / 9
  else if (q.unit === 'K') celsius = q.value - 273.15
  else return null
  return unit === '°F' ? (celsius * 9) / 5 + 32 : celsius
}

/** A humidity state as a percentage; unreadable or foreign units give null. */
export function percentOf(state: string | undefined): number | null {
  const q = parseQuantity(state)
  if (!q || (q.unit !== '' && q.unit !== '%')) return null
  return q.value
}

function mean(values: number[], decimals: number): number | null {
  if (!values.length) return null
  const f = 10 ** decimals
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * f) / f
}

export interface HouseSummary {
  /** Entries that exist per kind, with or without a state. */
  entries: Record<HouseKind, HouseEntry[]>
  /** Entries per kind that count now; the readings for temperature and humidity. */
  active: Record<HouseKind, HouseEntry[]>
  temperature: number | null
  humidity: number | null
}

const emptyKinds = (): Record<HouseKind, HouseEntry[]> =>
  Object.fromEntries(HOUSE_KINDS.map((k) => [k.id, [] as HouseEntry[]])) as Record<HouseKind, HouseEntry[]>

/** What counts now and the averages of the house, the temperature in the unit of the site. */
export function summarize(
  entries: HouseEntry[],
  stateOf: (name: string) => string | undefined,
  temperatureUnit: TemperatureUnit = '°C'
): HouseSummary {
  const all = emptyKinds()
  const active = emptyKinds()
  const temperatures: number[] = []
  const humidities: number[] = []
  for (const entry of entries) {
    all[entry.kind].push(entry)
    if (entry.kind === 'temperature') {
      const value = temperatureOf(stateOf(entry.names[0]), temperatureUnit)
      if (value !== null) {
        temperatures.push(value)
        active.temperature.push(entry)
      }
    } else if (entry.kind === 'humidity') {
      const value = percentOf(stateOf(entry.names[0]))
      if (value !== null) {
        humidities.push(value)
        active.humidity.push(entry)
      }
    } else if (entry.names.some((n) => isActive(entry.kind, stateOf(n)))) {
      active[entry.kind].push(entry)
    }
  }
  return { entries: all, active, temperature: mean(temperatures, 1), humidity: mean(humidities, 0) }
}

/** The Home card that shows most of the entries, or null when none has one. */
export function bestCard(entries: readonly HouseEntry[]): { tab: 'equipment' | 'properties'; key: string } | null {
  const counts = new Map<string, number>()
  for (const e of entries) if (e.cardTab) counts.set(`${e.cardTab}:${e.cardKey}`, (counts.get(`${e.cardTab}:${e.cardKey}`) ?? 0) + 1)
  let best: string | null = null
  for (const [k, n] of counts) if (best === null || n > (counts.get(best) ?? 0)) best = k
  if (best === null) return null
  const at = best.indexOf(':')
  return { tab: best.substring(0, at) as 'equipment' | 'properties', key: best.substring(at + 1) }
}
