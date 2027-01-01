import { isChildOf, relatesToOf, semanticsOf, type GlanceItem } from './glance-helpers'
import { binary, countLine, percentage, stateType, type StateLine } from './state-line'
import { lightPoints, openingPoints, powerPoints } from './status-points'

type Reading = (state: string, item: GlanceItem) => boolean | null

interface Kind {
  /** The texts below `home.cards.state.`. */
  text: string
  /** The Items of one device that have to do with its state, or the device itself when it has none. */
  points: (device: GlanceItem) => GlanceItem[]
  /** Those of them that really tell it, all by default. */
  telling?: (points: GlanceItem[], device: GlanceItem) => GlanceItem[]
  read: Reading
  /** Whether another kind of Item of the same device can make up for a missing state, such as the brightness of a lamp for its color. */
  alternatives?: boolean
}

/** A device of a card with the Items that tell its state. */
export interface Device {
  kind: Kind
  points: GlanceItem[]
}

const isLockState = (point: GlanceItem) => isChildOf(relatesToOf(point), 'Property_Opening_LockState')
const isContact = (item: GlanceItem) => stateType(item) === 'Contact'
/** A switch that moves a door or a blind does not tell where it is. */
const isMover = (item: GlanceItem) =>
  stateType(item) === 'Switch' && ['Point_Control', 'Equipment'].some((s) => isChildOf(semanticsOf(item), s))

const readLight: Reading = (state) => {
  const hsb = state.split(',')
  if (hsb.length === 3) return Number.parseFloat(hsb[2]) > 0
  const level = percentage(state)
  return level === null ? binary(state) : level > 0
}

const readPower: Reading = (state, item) => {
  if (['PLAY', 'FASTFORWARD', 'REWIND'].includes(state)) return true
  if (state === 'PAUSE') return false
  return stateType(item) === 'Dimmer' ? readLight(state, item) : binary(state)
}

const readCovering: Reading = (state, item) => {
  const position = ['Rollershutter', 'Dimmer'].includes(stateType(item)) ? percentage(state) : null
  return position === null ? binary(state) : position < 100
}

const readOpening: Reading = (state, item) => (stateType(item) === 'Rollershutter' ? readCovering(state, item) : binary(state))

const readLock: Reading = (state, item) => {
  if (state === 'UNLOCKED') return true
  if (state === 'LOCKED') return false
  // the ON of a Switch means locked for one lock and unlocked for another, and a plain CLOSED can be the door
  return isLockState(item) && !['ON', 'OFF'].includes(state) ? binary(state) : null
}

function tellingDoor(points: GlanceItem[], device: GlanceItem): GlanceItem[] {
  // a Rollershutter on a window or another door is usually the shutter in front of it
  const travels = ['Equipment_Door_GarageDoor', 'Equipment_Door_Gate'].some((s) => isChildOf(semanticsOf(device), s))
  const positions = points.filter((p) => !isLockState(p) && !isMover(p) && (travels || stateType(p) !== 'Rollershutter'))
  const contacts = positions.filter(isContact)
  return contacts.length ? contacts : positions
}

function tellingLock(points: GlanceItem[]): GlanceItem[] {
  const lockStates = points.filter(isLockState)
  return lockStates.length ? lockStates : points.filter((p) => !isContact(p))
}

const LIGHT: Kind = { text: 'on', points: (d) => lightPoints({ equipment: [d], properties: [] }), read: readLight, alternatives: true }
const POWER: Kind = { text: 'on', points: (d) => powerPoints([d]), read: readPower }
const openings = (device: GlanceItem) => openingPoints([device])
const DOOR: Kind = { text: 'open', points: openings, telling: tellingDoor, read: readOpening }
const COVERING: Kind = { text: 'open', points: openings, telling: (points) => points.filter((p) => !isMover(p)), read: readCovering }
const LOCK: Kind = { text: 'unlocked', points: openings, telling: tellingLock, read: readLock }

const KINDS: [string, Kind][] = [
  ['Equipment_LightSource', LIGHT],
  ['Equipment_Window', DOOR],
  ['Equipment_Door', DOOR],
  ['Equipment_WindowCovering', COVERING],
  ['Equipment_Lock', LOCK],
  ['Equipment_HVAC', POWER],
  ['Equipment_AudioVisual_Display', POWER],
  ['Equipment_AudioVisual_Screen', POWER],
  ['Equipment_AudioVisual_Receiver', POWER],
  ['Equipment_AudioVisual_Speaker', POWER],
  ['Equipment_AudioVisual_MediaPlayer', POWER],
  ['Equipment_VoiceAssistant', POWER]
]

const entryOf = (equipment: GlanceItem) => KINDS.find(([equipmentClass]) => isChildOf(semanticsOf(equipment), equipmentClass))

/** The device without the parts that are devices of their own: listed on the same card, or of another class, such as the lock of a door. */
function withoutOwnDevices(device: GlanceItem, listed: Set<string>, equipmentClass: string): GlanceItem {
  const parts = (device.equipment ?? []).filter((e) => !listed.has(e.name) && (entryOf(e)?.[0] ?? equipmentClass) === equipmentClass)
  return { ...device, equipment: parts.map((e) => withoutOwnDevices(e, listed, equipmentClass)) }
}

const holdsListed = (device: GlanceItem, listed: Set<string>): boolean =>
  (device.equipment ?? []).some((e) => listed.has(e.name) || holdsListed(e, listed))

/** The devices of a card, none when its class has no state that can be said. */
export function cardDevices(equipment: GlanceItem[]): Device[] {
  const entry = equipment.length ? entryOf(equipment[0]) : undefined
  if (!entry) return []
  const [equipmentClass, kind] = entry
  const listed = new Set(equipment.map((e) => e.name))
  return equipment.flatMap((e) => {
    const points = kind.points(withoutOwnDevices(e, listed, equipmentClass))
    // a group of devices that has no point of its own is no device beside them
    if (holdsListed(e, listed) && points.every((p) => p.name === e.name)) return []
    return [{ kind, points: kind.telling?.(points, e) ?? points }]
  })
}

const equipmentOf = (item: GlanceItem) => (isChildOf(semanticsOf(item), 'Equipment') ? item : item.parent)?.name

function readDevice({ kind, points }: Device, stateOf: (name: string) => string): boolean | null {
  const readings = points.map((point) => ({ point, active: kind.read(stateOf(point.name), point) }))
  if (readings.some((r) => r.active)) return true
  const known = readings.filter((r) => r.active === false).map((r) => r.point)
  // two Items of the same type can be two channels, so one does not tell about the other
  const hasAlternative = (point: GlanceItem) =>
    known.some((k) => equipmentOf(k) === equipmentOf(point) && stateType(k) !== stateType(point))
  const complete = readings.every((r) => r.active === false || (kind.alternatives && hasAlternative(r.point)))
  return known.length && complete ? false : null
}

/** How many devices of a card are on, open or unlocked; null when that cannot be said. */
export const equipmentLine = (devices: Device[], stateOf: (name: string) => string): StateLine | null =>
  countLine(
    devices[0]?.kind.text,
    devices.map((d) => readDevice(d, stateOf))
  )
