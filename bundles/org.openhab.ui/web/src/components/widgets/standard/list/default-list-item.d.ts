export interface ListComponent {
  component: string
  config: Record<string, unknown>
  slots: Record<string, unknown[]>
}

export default function itemDefaultListComponent(item: unknown, footer?: unknown): ListComponent
export function itemContextLabel(item: unknown, config?: unknown, considerItem?: boolean): unknown
export function itemPathLabel(item: unknown, trimStart?: unknown, trimEnd?: unknown, includeItem?: boolean): unknown
export function itemAccordionEquipmentComponent(item: unknown, config?: unknown, hasLocationContext?: boolean): ListComponent
export function equipmentListComponent(items: unknown[], config?: unknown, hasLocationContext?: boolean): ListComponent
