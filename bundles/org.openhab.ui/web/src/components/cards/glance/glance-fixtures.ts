import type { GlanceItem } from './glance-helpers'

/** An Item of a test model; a type such as `Group:Switch` is a group with a state. */
function item(name: string, itemType: string, semantics: string, config: object, rest: object): GlanceItem {
  const [type, groupType] = itemType.startsWith('Group') ? itemType.split(':') : [itemType]
  return { name, type, groupType, metadata: { semantics: { value: semantics, config } }, ...rest } as unknown as GlanceItem
}

export const point = (name: string, type: string, semantics: string, relatesTo?: string): GlanceItem =>
  item(name, type, semantics, relatesTo ? { relatesTo } : {}, {})

export function device(
  name: string,
  semantics: string,
  points: GlanceItem[] = [],
  equipment: GlanceItem[] = [],
  type = 'Group'
): GlanceItem {
  const own = item(name, type, semantics, {}, { equipment })
  own.points = points.map((p) => ({ ...p, parent: own }))
  return own
}

export const lamp = (name: string, equipment: GlanceItem[] = []): GlanceItem =>
  device(name, 'Equipment_LightSource_Lightbulb', [point(`${name}_Light`, 'Switch', 'Point_Control_Switch', 'Property_Light')], equipment)

export const contact = (name: string): GlanceItem => point(name, 'Contact', 'Point_Status', 'Property_Opening_OpenState')
