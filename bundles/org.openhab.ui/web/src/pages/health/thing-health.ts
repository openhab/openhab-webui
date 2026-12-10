// Helpers for the thing status health pages; the data comes from /rest/things/health.

import dayjs from 'dayjs'

export interface ThingStatusInfo {
  status: string
  statusDetail: string
  description?: string
}

export interface Outage {
  start: number
  end?: number
  cause: 'OWN' | 'BRIDGE'
  duration: number
}

export interface ThingHealth {
  UID: string
  label?: string
  thingTypeUID: string
  bridgeUID?: string
  statusInfo: ThingStatusInfo
  statusSince: number
  windowStart: number
  ownOutages: number
  bridgeOutages: number
  onlineDuration: number
  outageDuration: number
  averageUptime?: number
  averageOutageDuration?: number
  lastOutage?: Outage
  longestOutage?: Outage
  ownOutagesTotal: number
  bridgeOutagesTotal: number
  dismissedAt?: number
  unacknowledgedOwnOutages: number
  unacknowledgedBridgeOutages: number
  silenced: boolean
  bridgeSilenced: boolean
  issue: boolean
}

// 'disabled' is shown as a separate list in the not online tab
export type HealthList = 'notOnline' | 'disabled' | 'unstable' | 'silenced'

export interface BridgeGroup {
  // UID of the bridge, or undefined for the group of standalone things
  bridgeUID?: string
  // the bridge itself, if it is known
  bridge?: ThingHealth
  things: ThingHealth[]
}

const BRIDGE_DETAILS = ['BRIDGE_OFFLINE', 'BRIDGE_UNINITIALIZED']

/**
 * Formats a duration in milliseconds using its two most significant units, e.g. "2d 3h", "4m 10s". Durations below
 * `millisecondsBelow` (default one second) are shown in milliseconds, e.g. "14ms" or "2450ms".
 */
export function formatDuration(millis?: number | null, millisecondsBelow = 1000): string {
  if (millis === undefined || millis === null || Number.isNaN(millis)) return '-'
  if (millis < millisecondsBelow) return `${Math.max(0, Math.round(millis))}ms`
  const totalSeconds = Math.max(0, Math.floor(millis / 1000))
  const units: [number, string][] = [
    [Math.floor(totalSeconds / 86400), 'd'],
    [Math.floor((totalSeconds % 86400) / 3600), 'h'],
    [Math.floor((totalSeconds % 3600) / 60), 'm'],
    [totalSeconds % 60, 's']
  ]
  const first = units.findIndex(([value]) => value > 0)
  return units
    .slice(first, first + 2)
    .filter(([value]) => value > 0)
    .map(([value, unit]) => `${value}${unit}`)
    .join(' ')
}

/**
 * Whether the change at `index` happened less than 2 full seconds from a neighbouring change, in which case its time
 * should be shown with millisecond precision so that the order of quick successive changes is visible.
 */
export function needsMilliseconds(timestamps: number[], index: number): boolean {
  const time = timestamps[index]
  const near = (other?: number) => other !== undefined && Math.abs(time - other) < 2000
  return near(timestamps[index - 1]) || near(timestamps[index + 1])
}

/** Formats a timestamp in the given locale, optionally with milliseconds. */
export function formatTimestamp(millis: number, locale?: string, withMilliseconds = false): string {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }
  if (withMilliseconds) options.fractionalSecondDigits = 3
  return new Date(millis).toLocaleString(locale, options)
}

/** Percentage of time online among online and outage time in the window, or undefined if nothing was measured. */
export function availability(thing: ThingHealth): number | undefined {
  const total = thing.onlineDuration + thing.outageDuration
  if (total <= 0) return undefined
  return (thing.onlineDuration / total) * 100
}

export function isBridgeCaused(statusInfo: ThingStatusInfo): boolean {
  return BRIDGE_DETAILS.includes(statusInfo.statusDetail)
}

export function isDisabled(thing: ThingHealth): boolean {
  return thing.statusInfo.statusDetail === 'DISABLED'
}

/**
 * Not online and not disabled, and not hidden because the thing or (for bridge-caused problems) its bridge is
 * silenced.
 */
export function isNotOnline(thing: ThingHealth): boolean {
  if (thing.silenced || thing.statusInfo.status === 'ONLINE' || isDisabled(thing)) return false
  return !(thing.bridgeSilenced && isBridgeCaused(thing.statusInfo))
}

/** Has outages that were not dismissed, ignoring bridge-caused outages if the bridge is silenced. */
export function isUnstable(thing: ThingHealth): boolean {
  if (thing.silenced) return false
  return thing.unacknowledgedOwnOutages > 0 || (thing.unacknowledgedBridgeOutages > 0 && !thing.bridgeSilenced)
}

export function unacknowledgedOutages(thing: ThingHealth): number {
  return thing.unacknowledgedOwnOutages + (thing.bridgeSilenced ? 0 : thing.unacknowledgedBridgeOutages)
}

const byLabel = (a: ThingHealth, b: ThingHealth) => (a.label || a.UID).localeCompare(b.label || b.UID)

export function thingsForList(things: ThingHealth[], list: HealthList): ThingHealth[] {
  switch (list) {
    case 'notOnline':
      // longest-lasting problems first
      return things.filter(isNotOnline).sort((a, b) => a.statusSince - b.statusSince)
    case 'disabled':
      return things.filter((thing) => !thing.silenced && isDisabled(thing)).sort(byLabel)
    case 'unstable':
      return things.filter(isUnstable).sort((a, b) => unacknowledgedOutages(b) - unacknowledgedOutages(a))
    case 'silenced':
      return things.filter((thing) => thing.silenced).sort(byLabel)
  }
}

/**
 * Groups the listed things by their bridge, keeping the order of the list within and across groups. A listed bridge is
 * placed first in its own group; things without a bridge are collected in a final group without a bridge UID.
 *
 * @param things the things to group
 * @param allThings all known things, used to look up bridges that are not in the list
 */
export function groupByBridge(things: ThingHealth[], allThings: ThingHealth[] = things): BridgeGroup[] {
  const byUID = new Map(allThings.map((thing) => [thing.UID, thing]))
  const bridgeUIDs = new Set(allThings.map((thing) => thing.bridgeUID).filter((uid): uid is string => !!uid))
  const groups = new Map<string, BridgeGroup>()
  const standalone: ThingHealth[] = []
  for (const thing of things) {
    const key = thing.bridgeUID || (bridgeUIDs.has(thing.UID) ? thing.UID : undefined)
    if (!key) {
      standalone.push(thing)
      continue
    }
    let group = groups.get(key)
    if (!group) {
      group = { bridgeUID: key, bridge: byUID.get(key), things: [] }
      groups.set(key, group)
    }
    if (thing.UID === key) {
      group.things.unshift(thing)
    } else {
      group.things.push(thing)
    }
  }
  const result = [...groups.values()]
  if (standalone.length) result.push({ things: standalone })
  return result
}

/**
 * The UIDs of a bridge and of all things below it, including the things of its sub-bridges.
 */
export function bridgeAndChildren(bridgeUID: string, allThings: ThingHealth[]): string[] {
  const result = [bridgeUID]
  for (let index = 0; index < result.length; index++) {
    const parent = result[index]
    for (const thing of allThings) {
      if (thing.bridgeUID === parent && !result.includes(thing.UID)) result.push(thing.UID)
    }
  }
  return result
}

export interface Transition {
  timestamp: number
  from: ThingStatusInfo
  to: ThingStatusInfo
}

/**
 * The status the thing went to when the outage started, i.e. the status that caused it, or undefined if that transition
 * is not known.
 */
export function outageStatus(outage: Outage, transitions: Transition[]): ThingStatusInfo | undefined {
  return transitions.find((transition) => transition.timestamp === outage.start && transition.from.status === 'ONLINE')?.to
}

/** The status detail, or the status if it has no detail, followed by the description. */
export function statusText(statusInfo: ThingStatusInfo): string {
  const detail = statusInfo.statusDetail !== 'NONE' ? statusInfo.statusDetail : statusInfo.status
  return statusInfo.description ? `${detail} ${statusInfo.description}` : detail
}

export interface TimelineSegment {
  start: number
  end: number
  statusInfo: ThingStatusInfo
}

/**
 * The periods spent in each status from `windowStart` until `now`, taken from the transitions (oldest first). The
 * time before the first transition in the window is left out, as it is unknown whether openHAB was running then.
 */
export function statusSegments(transitions: Transition[], windowStart: number, now: number): TimelineSegment[] {
  return transitions
    .map((transition, index) => ({
      start: Math.max(transition.timestamp, windowStart),
      end: index + 1 < transitions.length ? transitions[index + 1].timestamp : now,
      statusInfo: transition.to
    }))
    .filter((segment) => segment.end > windowStart && segment.end >= segment.start)
}

// the standard periods of the MainUI charts
export const PERIODS = ['h', '2h', '4h', '12h', 'D', '2D', '3D', 'W', '2W', 'M', '2M', '4M', '6M', 'Y', '2Y', '3Y', '5Y', '10Y']

const PERIOD_UNITS: Record<string, dayjs.ManipulateType> = { h: 'hour', D: 'day', W: 'week', M: 'month', Y: 'year' }

/** The start of a period such as "2h" or "W" (see {@link PERIODS}) that ends at `end`. */
export function periodStart(period: string, end: number): number {
  const match = /^(\d*)([hDWMY])$/.exec(period)
  if (!match) throw new Error(`Unknown period: ${period}`)
  return dayjs(end)
    .subtract(Number(match[1] || 1), PERIOD_UNITS[match[2]])
    .valueOf()
}

export interface MaintenanceWindow {
  id?: string
  label: string
  type: 'ONCE' | 'RECURRING'
  start?: number
  end?: number
  days?: string[]
  time?: string
  duration?: number
}

export interface MaintenanceOccurrence {
  start: number
  end: number
  label: string
}

export const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

/** Short localized name of a day such as "MONDAY". */
export function weekdayName(day: string, locale?: string): string {
  // 2024-01-01 was a Monday
  return new Date(2024, 0, 1 + WEEKDAYS.indexOf(day)).toLocaleDateString(locale, { weekday: 'short' })
}

/** Describes when a maintenance window happens, e.g. "Mon, Fri at 03:00 for 15m". */
export function describeMaintenanceWindow(window: MaintenanceWindow, locale?: string): string {
  if (window.type === 'ONCE') {
    const format = (millis?: number) => (millis === undefined ? '?' : formatTimestamp(millis, locale).replace(/:00$/, ''))
    return `${format(window.start)} – ${format(window.end)}`
  }
  const days = window.days || []
  const when =
    days.length === 0 || days.length === WEEKDAYS.length
      ? 'Every day'
      : WEEKDAYS.filter((day) => days.includes(day))
          .map((day) => weekdayName(day, locale))
          .join(', ')
  return `${when} at ${(window.time || '?').substring(0, 5)} for ${formatDuration(window.duration)}`
}
