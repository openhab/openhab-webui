import type { GlanceItem } from './glance-helpers'

/** What a card says about its devices, as a text below `home.cards.state.` and its parameters. */
export interface StateLine {
  key: string
  params: Record<string, string | number>
}

/** The Item type, for a Group the type of its state. */
export const stateType = (item: GlanceItem): string => ((item as { groupType?: string }).groupType ?? item.type ?? '').split(':')[0]

/** A percentage or a plain number, or null for any other state, such as a number with another unit. */
export function percentage(state: string): number | null {
  const match = /^(\d+(?:\.\d+)?) ?%?$/.exec(state)
  return match ? Number(match[1]) : null
}

/** Whether an ON/OFF or OPEN/CLOSED state is the active one, or null when it is neither. */
export function binary(state: string): boolean | null {
  if (state === 'ON' || state === 'OPEN') return true
  return state === 'OFF' || state === 'CLOSED' ? false : null
}

/**
 * The line for the readings of a card's devices: active, not active, or null when the state of a device does not tell. A missing
 * state never leads to a claim about all devices.
 */
export function countLine(kind: string | undefined, readings: (boolean | null)[]): StateLine | null {
  const total = readings.length
  const n = readings.filter((r) => r === true).length
  const unknown = readings.filter((r) => r === null).length
  if (!kind || !total || (n === 0 && unknown)) return null

  let form = 'some'
  if (total === 1) form = n ? 'yes' : 'no'
  else if (n === 0) form = 'none'
  else if (unknown) form = 'partly'
  return { key: `${kind}.${form}`, params: { n, total, unknown } }
}
