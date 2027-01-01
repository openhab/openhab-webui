import { allEquipmentPoints, equipmentNoPointsSelected, findEquipment, findPoints, type GlanceItem } from './glance-helpers'

export type StatusType =
  | 'alarms'
  | 'battery'
  | 'lights'
  | 'windows'
  | 'doors'
  | 'garagedoors'
  | 'blinds'
  | 'presence'
  | 'lock'
  | 'climate'
  | 'screens'
  | 'projectors'
  | 'speakers'

export interface GlanceElement {
  equipment: GlanceItem[]
  properties: GlanceItem[]
}

/** The semantic classes of a status and whether their subclasses count too. */
const OPENINGS: Partial<Record<StatusType, { classes: string[]; subclasses: boolean }>> = {
  windows: { classes: ['Equipment_Window'], subclasses: false },
  doors: {
    classes: [
      'Equipment_Door',
      'Equipment_Door_FrontDoor',
      'Equipment_Door_BackDoor',
      'Equipment_Door_InnerDoor',
      'Equipment_Door_CellarDoor',
      'Equipment_Door_SideDoor'
    ],
    subclasses: false
  },
  garagedoors: { classes: ['Equipment_Door_GarageDoor'], subclasses: false },
  blinds: { classes: ['Equipment_WindowCovering'], subclasses: true },
  lock: { classes: ['Equipment_Lock'], subclasses: false }
}

const POWERED: Partial<Record<StatusType, { class: string; subclasses: boolean }[]>> = {
  climate: [{ class: 'Equipment_HVAC', subclasses: true }],
  screens: [
    { class: 'Equipment_AudioVisual_Display', subclasses: false },
    { class: 'Equipment_AudioVisual_Display_Television', subclasses: false },
    { class: 'Equipment_AudioVisual_Screen', subclasses: true }
  ],
  speakers: [
    { class: 'Equipment_AudioVisual_Receiver', subclasses: false },
    { class: 'Equipment_AudioVisual_Speaker', subclasses: false },
    { class: 'Equipment_VoiceAssistant', subclasses: false },
    { class: 'Equipment_AudioVisual_MediaPlayer', subclasses: false }
  ],
  projectors: [{ class: 'Equipment_AudioVisual_Display_Projector', subclasses: false }]
}

const LIGHT_PROPERTIES = ['Property_Color', 'Property_Brightness', 'Property_Light']

function lightPropertyPoints(points: GlanceItem[]): GlanceItem[] {
  return ['Point_Control', 'Point_Status'].flatMap((point) =>
    LIGHT_PROPERTIES.flatMap((property) => findPoints(points, point, true, property))
  )
}

/** The Items that tell which lights are on, of a location or of a set of equipment. */
export function lightPoints(element: GlanceElement): GlanceItem[] {
  // For a user: It is advisable that lights represented as a point on a location are not represented anywhere in the model as a light point in an equipment,
  // or they will be counted twice (possibly in different locations). Therefore only tag one light point for a given physical light.
  const points = [
    ...lightPropertyPoints(element.properties),
    ...element.equipment.flatMap((e) => lightPropertyPoints(allEquipmentPoints([e], true)))
  ]
  // For light source equipment not yet covered above we look beyond property light, color and brightness,
  // but will only consider one point (first in the list), with priority to switch.
  // In summary: assumption is the equipment represents a unique light.
  const uncovered = findEquipment(element.equipment, 'Equipment_LightSource', true, true).filter(
    (e) => !e.points?.some((p) => points.includes(p))
  )
  uncovered.forEach((e) => {
    const own = [
      ...findPoints(e.points, 'Point_Control_Switch', false),
      ...findPoints(e.points, 'Point_Control', true),
      ...findPoints(e.points, 'Point_Status', true)
    ]
    points.push(...own.slice(0, 1))
  })
  // Also include LightSource tagged equipment items that have no points themselves and no points in the children.
  points.push(...equipmentNoPointsSelected(uncovered, points, true))
  return points
}

/** The Items that tell whether equipment is open: its opening points, and the equipment itself when it has none. */
export function openingPoints(equipment: GlanceItem[]): GlanceItem[] {
  const points = findPoints(allEquipmentPoints(equipment, true), 'Point', true, 'Property_Opening', true)
  return [...points, ...equipmentNoPointsSelected(equipment, points, true)]
}

/** The Items that tell whether equipment is powered on: its power points, and the equipment itself when it has none. */
export function powerPoints(equipment: GlanceItem[]): GlanceItem[] {
  const all = allEquipmentPoints(equipment, true)
  const points = [...findPoints(all, 'Point_Status', false, 'Property_Power'), ...findPoints(all, 'Point_Control', true, 'Property_Power')]
  return [...points, ...equipmentNoPointsSelected(equipment, points, true)]
}

/** The Items whose states tell the given status of a location or of a set of equipment. An Item can be listed more than once. */
export function statusPoints(type: StatusType, element: GlanceElement): GlanceItem[] {
  const { equipment, properties } = element

  if (type === 'lights') return lightPoints(element)

  const opening = OPENINGS[type]
  if (opening) return openingPoints(opening.classes.flatMap((c) => findEquipment(equipment, c, opening.subclasses, true)))

  const powered = POWERED[type]
  if (powered) return powerPoints(powered.flatMap((p) => findEquipment(equipment, p.class, p.subclasses, true)))

  const sources = [properties, allEquipmentPoints(equipment, true)]
  switch (type) {
    case 'battery':
      return sources.flatMap((s) => findPoints(s, 'Point', true, 'Property_LowBattery'))
    case 'presence':
      return sources.flatMap((s) => [
        ...findPoints(s, 'Point', true, 'Property_Presence'),
        ...findPoints(s, 'Point', true, 'Property_Motion')
      ])
    case 'alarms':
      return sources.flatMap((s) => findPoints(s, 'Point_Alarm', true))
    default:
      return []
  }
}

/** Whether a state counts for the status: on, open, lit or playing. */
export function isActiveState(type: StatusType, state: string): boolean {
  switch (type) {
    case 'lock':
      return state === 'ON' || state === 'OPEN' || /^unlocked$/i.test(state)
    case 'blinds':
      return state === 'OPEN' || state === 'ON' || Number.parseInt(state) === 0
    case 'lights':
      return (
        state === 'ON' ||
        (state.split(',').length === 3 && state.split(',')[2] !== '0') ||
        (state.indexOf(',') < 0 && Number.parseInt(state) > 0)
      )
    case 'projectors':
    case 'screens':
    case 'speakers':
      return state === 'ON' || state === 'PLAY' || state === 'FASTFORWARD' || state === 'REWIND'
    default:
      return state === 'ON' || state === 'OPEN'
  }
}
