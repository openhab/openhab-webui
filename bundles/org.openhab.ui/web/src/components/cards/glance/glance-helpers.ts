import type * as api from '@/api'

export interface GlanceItem extends api.EnrichedItem {
  points?: GlanceItem[]
  equipment?: GlanceItem[]
  parent?: GlanceItem | null
}

export const semanticsOf = (item: GlanceItem) => item.metadata?.semantics?.value as string | undefined
export const relatesToOf = (item: GlanceItem) => (item.metadata?.semantics?.config as { relatesTo?: string } | undefined)?.relatesTo

/**
 * Check if the given semantic value is a child of the given potential parent semantic value
 * @param {String} semanticValue the value to be checked whether it is a child of the parent value
 * @param {String} potentialSemanticParent the potential parent semantic value
 * @returns true if semanticValue is a child of potentialSemanticParent
 */
export function isChildOf(semanticValue: string | undefined, potentialSemanticParent: string): boolean {
  return !semanticValue || semanticValue.trim() === ''
    ? false
    : semanticValue.indexOf(potentialSemanticParent) !== 0
      ? false
      : semanticValue.length === potentialSemanticParent.length
        ? true
        : semanticValue.charAt(potentialSemanticParent.length) === '_'
}

/**
 * Retrieves equipment based on their semantic class
 * @param {Array} arr the array of equipment items and points to search
 * @param {String} value the semantic class (value) to find
 * @param {Boolean} partial match subclasses
 * @param {Boolean} subEquipment include sub-equipment
 */
export function findEquipment(arr: GlanceItem[], value: string, partial: boolean, subEquipment?: boolean): GlanceItem[] {
  const equipment = arr.filter((e) => (partial ? isChildOf(semanticsOf(e), value) : semanticsOf(e) === value))
  if (subEquipment) {
    equipment.push(
      ...arr
        .filter((e) => e.equipment)
        .map((e) => findEquipment(e.equipment ?? [], value, partial, subEquipment))
        .flat()
    )
  }
  return equipment
}

/**
 * Retrieve the flattened list of points from the provided equipment collection
 * @param {Array} equipment the equipment collection
 * @param {Boolean} subEquipment include points on sub-equipment
 * @return {Array} the flattened list of points
 */
export function allEquipmentPoints(equipment: GlanceItem[], subEquipment?: boolean): GlanceItem[] {
  const points = equipment.flatMap((e) => e.points || [])
  if (subEquipment) {
    points.push(
      ...equipment
        .filter((e) => e.equipment)
        .map((e) => allEquipmentPoints(e.equipment ?? [], subEquipment))
        .flat()
    )
  }
  return points
}

/**
 * Checks whether the provided equipment item has any of the provided points.
 * @param {Object} equipment the equipment collection
 * @param {Boolean} subEquipment include points on sub-equipment
 * @param {Array|Set} points points to check for
 * @return {Boolean}
 */
export function equipmentHasPoint(equipment: GlanceItem, subEquipment: boolean, points: Set<GlanceItem>): boolean {
  if (equipment.points && equipment.points.some((p) => points.has(p))) {
    return true
  }

  if (subEquipment && equipment.equipment) {
    return equipment.equipment.some((child) => equipmentHasPoint(child, subEquipment, points))
  }

  return false
}

/**
 * Retrieves points based on their semantic class and eventual related property
 * @param {Array} arr the array of source points
 * @param {String} value the semantic class (value) to find
 * @param {Boolean} partial match subclasses
 * @param {String} property return only points also related to this property
 * @param {Boolean} children match child properties
 */
export function findPoints(
  arr: GlanceItem[] | undefined,
  value: string,
  partial: boolean,
  property?: string,
  children?: boolean
): GlanceItem[] {
  if (!arr) return []
  const points = arr.filter((p) => (partial ? isChildOf(semanticsOf(p), value) : semanticsOf(p) === value))
  if (!property) return points
  return points.filter((p) => (children ? isChildOf(relatesToOf(p), property) : relatesToOf(p) === property))
}

/**
 * Returns a filtered list of equipment that has no points in the list of points
 * @param {Array} arr the array of equipment
 * @param {Array} points an array of points to check against
 * @param {Boolean} subEquipment also check points on sub-equipment
 */
export function equipmentNoPointsSelected(arr: GlanceItem[], points: GlanceItem[], subEquipment: boolean): GlanceItem[] {
  // use Set for lookup in O(1) time
  const pointsSet = new Set(points)

  return arr.filter((e) => !equipmentHasPoint(e, subEquipment, pointsSet))
}
