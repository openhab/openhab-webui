export function isChildOf(semanticValue: string | undefined, potentialSemanticParent: string): boolean
export function findEquipment(arr: unknown[], value: string, partial?: boolean, subEquipment?: boolean): unknown[]
export function allEquipmentPoints(equipment: unknown[], subEquipment?: boolean): unknown[]
export function equipmentHasPoint(equipment: unknown, subEquipment: boolean, points: unknown[] | Set<unknown>): boolean
export function findPoints(arr: unknown[], value: string, partial?: boolean, property?: string, children?: boolean): unknown[]
export function equipmentNoPointsSelected(arr: unknown[], points: unknown[], subEquipment?: boolean): unknown[]
