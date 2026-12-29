import { isChildOf, relatesToOf, semanticsOf, type GlanceItem } from './glance-helpers'
import { binary, countLine, percentage, stateType, type StateLine } from './state-line'
import { lightPoints, openingPoints, powerPoints } from './status-points'

type Reading = (state: string, item: GlanceItem) => boolean | null

interface Kind {
  /** The texts below `home.cards.state.`. */
  text: string
  /** The Items that tell the state of one device. */
  points: (device: GlanceItem) => GlanceItem[]
  read: Reading
  /** Whether every Item has to be known before a device is said to be off or closed. */
  strict: boolean
}

/** A device of a card with the Items that tell its state. */
export interface Device {
  kind: Kind
  points: GlanceItem[]
}

const isLockState = (point: GlanceItem) => isChildOf(relatesToOf(point), 'Property_Opening_LockState')
const isContact = (item: GlanceItem) => stateType(item) === 'Contact'
/** On a lock, a contact for the open state tells about the door and not about the lock. */
const isDoorSensor = (point: GlanceItem) =>
  isContact(point) && (relatesToOf(point) === 'Property_Opening_OpenState' || semanticsOf(point) === 'Point_Status_OpenState')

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

const readOpening: Reading = (state, item) => {
  if (stateType(item) === 'Rollershutter') return readCovering(state, item)
  // the switch that moves a garage door does not tell where the door is
  return stateType(item) === 'Switch' && isChildOf(semanticsOf(item), 'Point_Control') ? null : binary(state)
}

const readLock: Reading = (state) => {
  // the ON of a Switch means locked for one lock and unlocked for another
  if (state === 'OPEN' || state === 'UNLOCKED') return true
  return state === 'CLOSED' || state === 'LOCKED' ? false : null
}

function doorPoints(device: GlanceItem): GlanceItem[] {
  const points = openingPoints([device]).filter((p) => !isLockState(p))
  const contacts = points.filter(isContact)
  return contacts.length ? contacts : points
}

function lockPoints(device: GlanceItem): GlanceItem[] {
  const points = openingPoints([device])
  const lockStates = points.filter(isLockState)
  return lockStates.length ? lockStates : points.filter((p) => !isDoorSensor(p))
}

const LIGHT: Kind = { text: 'on', points: (d) => lightPoints({ equipment: [d], properties: [] }), read: readLight, strict: false }
const POWER: Kind = { text: 'on', points: (d) => powerPoints([d]), read: readPower, strict: false }
const DOOR: Kind = { text: 'open', points: doorPoints, read: readOpening, strict: true }
const COVERING: Kind = { text: 'open', points: (d) => openingPoints([d]), read: readCovering, strict: true }
const LOCK: Kind = { text: 'unlocked', points: lockPoints, read: readLock, strict: true }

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
    return [{ kind, points }]
  })
}

function readDevice({ kind, points }: Device, stateOf: (name: string) => string): boolean | null {
  const readings = points.map((p) => kind.read(stateOf(p.name), p))
  if (readings.includes(true)) return true
  const known = kind.strict ? readings.length > 0 && !readings.includes(null) : readings.includes(false)
  return known ? false : null
}

/** How many devices of a card are on, open or unlocked; null when that cannot be said. */
export const equipmentLine = (devices: Device[], stateOf: (name: string) => string): StateLine | null =>
  countLine(
    devices[0]?.kind.text,
    devices.map((d) => readDevice(d, stateOf))
  )
