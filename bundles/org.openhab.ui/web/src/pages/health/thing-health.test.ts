import { describe, expect, it } from 'vitest'
import {
  availability,
  bridgeAndChildren,
  describeMaintenanceWindow,
  formatDuration,
  formatTimestamp,
  groupByBridge,
  needsMilliseconds,
  outageStatus,
  periodStart,
  statusSegments,
  statusText,
  isNotOnline,
  isUnstable,
  thingsForList,
  type ThingHealth
} from './thing-health'

function thing(uid: string, overrides: Partial<ThingHealth> = {}): ThingHealth {
  return {
    UID: uid,
    label: uid,
    thingTypeUID: 'test:type',
    statusInfo: { status: 'ONLINE', statusDetail: 'NONE' },
    statusSince: 0,
    windowStart: 0,
    ownOutages: 0,
    bridgeOutages: 0,
    onlineDuration: 0,
    outageDuration: 0,
    ownOutagesTotal: 0,
    bridgeOutagesTotal: 0,
    unacknowledgedOwnOutages: 0,
    unacknowledgedBridgeOutages: 0,
    silenced: false,
    bridgeSilenced: false,
    issue: false,
    ...overrides
  }
}

describe('formatDuration', () => {
  it('uses the two most significant units', () => {
    expect(formatDuration(0)).toBe('0ms')
    expect(formatDuration(14)).toBe('14ms')
    expect(formatDuration(999)).toBe('999ms')
    expect(formatDuration(1000)).toBe('1s')
    expect(formatDuration(42_000)).toBe('42s')
    expect(formatDuration(4 * 60_000 + 10_000)).toBe('4m 10s')
    expect(formatDuration(2 * 86_400_000 + 3 * 3_600_000 + 5 * 60_000)).toBe('2d 3h')
    expect(formatDuration(3_600_000 + 30_000)).toBe('1h')
  })

  it('uses milliseconds below the given threshold', () => {
    expect(formatDuration(2450, 3000)).toBe('2450ms')
    expect(formatDuration(3000, 3000)).toBe('3s')
  })

  it('handles missing values', () => {
    expect(formatDuration(undefined)).toBe('-')
    expect(formatDuration(null)).toBe('-')
  })
})

describe('availability', () => {
  it('is the share of online time', () => {
    expect(availability(thing('a', { onlineDuration: 900, outageDuration: 100 }))).toBe(90)
    expect(availability(thing('a'))).toBeUndefined()
  })
})

describe('filters', () => {
  const offline = { status: 'OFFLINE', statusDetail: 'COMMUNICATION_ERROR' }
  const bridgeOffline = { status: 'OFFLINE', statusDetail: 'BRIDGE_OFFLINE' }

  it('hides silenced things and bridge problems of silenced bridges', () => {
    expect(isNotOnline(thing('a', { statusInfo: offline }))).toBe(true)
    expect(isNotOnline(thing('a', { statusInfo: offline, silenced: true }))).toBe(false)
    expect(isNotOnline(thing('a', { statusInfo: bridgeOffline, bridgeSilenced: true }))).toBe(false)
    expect(isNotOnline(thing('a', { statusInfo: offline, bridgeSilenced: true }))).toBe(true)

    expect(isUnstable(thing('a', { unacknowledgedOwnOutages: 1 }))).toBe(true)
    expect(isUnstable(thing('a', { unacknowledgedBridgeOutages: 1, bridgeSilenced: true }))).toBe(false)
    expect(isUnstable(thing('a', { unacknowledgedOwnOutages: 1, silenced: true }))).toBe(false)
  })

  it('sorts each tab', () => {
    const things = [
      thing('recent', { statusInfo: offline, statusSince: 200 }),
      thing('old', { statusInfo: offline, statusSince: 100 }),
      thing('few', { unacknowledgedOwnOutages: 1 }),
      thing('many', { unacknowledgedOwnOutages: 2, unacknowledgedBridgeOutages: 3 }),
      thing('quiet', { silenced: true, statusInfo: offline }),
      thing('off', { statusInfo: { status: 'UNINITIALIZED', statusDetail: 'DISABLED' } }),
      thing('also-off', { statusInfo: { status: 'UNINITIALIZED', statusDetail: 'DISABLED' } })
    ]
    expect(thingsForList(things, 'notOnline').map((t) => t.UID)).toEqual(['old', 'recent'])
    expect(thingsForList(things, 'disabled').map((t) => t.UID)).toEqual(['also-off', 'off'])
    expect(thingsForList(things, 'unstable').map((t) => t.UID)).toEqual(['many', 'few'])
    expect(thingsForList(things, 'silenced').map((t) => t.UID)).toEqual(['quiet'])
  })
})

describe('groupByBridge', () => {
  it('groups listed things under their bridge, also when the bridge is not listed', () => {
    const bridge = thing('bridge')
    const listed = [
      thing('child1', { bridgeUID: 'bridge' }),
      thing('standalone'),
      thing('other-child', { bridgeUID: 'other-bridge' }),
      thing('child2', { bridgeUID: 'bridge' })
    ]
    const groups = groupByBridge(listed, [...listed, bridge])
    expect(groups.map((group) => [group.bridgeUID, group.bridge?.UID, group.things.map((t) => t.UID)])).toEqual([
      ['bridge', 'bridge', ['child1', 'child2']],
      ['other-bridge', undefined, ['other-child']],
      [undefined, undefined, ['standalone']]
    ])
  })

  it('places a listed bridge first in its own group', () => {
    const listed = [thing('child', { bridgeUID: 'bridge' }), thing('bridge')]
    const groups = groupByBridge(listed)
    expect(groups).toHaveLength(1)
    expect(groups[0].things.map((t) => t.UID)).toEqual(['bridge', 'child'])
  })
})

describe('bridgeAndChildren', () => {
  it('returns the bridge, its children and the things of its sub-bridges', () => {
    const things = [
      thing('child', { bridgeUID: 'bridge' }),
      thing('sub-bridge', { bridgeUID: 'bridge' }),
      thing('grandchild', { bridgeUID: 'sub-bridge' }),
      thing('other-child', { bridgeUID: 'other-bridge' }),
      thing('standalone')
    ]
    expect(bridgeAndChildren('bridge', [thing('bridge'), ...things])).toEqual(['bridge', 'child', 'sub-bridge', 'grandchild'])
  })

  it('returns the children of a bridge that has no entry itself', () => {
    expect(bridgeAndChildren('bridge', [thing('child', { bridgeUID: 'bridge' })])).toEqual(['bridge', 'child'])
  })
})

describe('timestamps', () => {
  it('needs milliseconds when a neighbouring change is less than 2 seconds away', () => {
    const timestamps = [10_000, 10_500, 12_499, 20_000, 30_000, 31_999]
    expect(timestamps.map((_, index) => needsMilliseconds(timestamps, index))).toEqual([true, true, true, false, true, true])
    expect(needsMilliseconds([10_000, 12_000], 0)).toBe(false)
  })

  it('formats with milliseconds only when asked', () => {
    const millis = Date.UTC(2026, 10, 28, 19, 6, 29, 45)
    expect(formatTimestamp(millis, 'en-GB', true)).toMatch(/:29\.045$/)
    expect(formatTimestamp(millis, 'en-GB')).toMatch(/:29$/)
  })
})

describe('statusSegments', () => {
  const online = { status: 'ONLINE', statusDetail: 'NONE' }
  const offline = { status: 'OFFLINE', statusDetail: 'COMMUNICATION_ERROR' }

  it('clips the segments to the window and ends the last one now', () => {
    const transitions = [
      { timestamp: 50, from: offline, to: online },
      { timestamp: 150, from: online, to: offline },
      { timestamp: 300, from: offline, to: online }
    ]
    expect(statusSegments(transitions, 100, 400)).toEqual([
      { start: 100, end: 150, statusInfo: online },
      { start: 150, end: 300, statusInfo: offline },
      { start: 300, end: 400, statusInfo: online }
    ])
  })

  it('drops segments that ended before the window', () => {
    const transitions = [
      { timestamp: 10, from: online, to: offline },
      { timestamp: 20, from: offline, to: online }
    ]
    expect(statusSegments(transitions, 100, 200)).toEqual([{ start: 100, end: 200, statusInfo: online }])
  })
})

describe('periodStart', () => {
  it('subtracts the period from the end', () => {
    const end = new Date(2026, 10, 29, 12, 0).getTime()
    expect(periodStart('h', end)).toBe(new Date(2026, 10, 29, 11, 0).getTime())
    expect(periodStart('12h', end)).toBe(new Date(2026, 10, 29, 0, 0).getTime())
    expect(periodStart('2D', end)).toBe(new Date(2026, 10, 27, 12, 0).getTime())
    expect(periodStart('W', end)).toBe(new Date(2026, 10, 22, 12, 0).getTime())
    expect(periodStart('M', end)).toBe(new Date(2026, 9, 29, 12, 0).getTime())
    expect(() => periodStart('x', end)).toThrow()
  })
})

describe('outageStatus', () => {
  it('is the status the thing left ONLINE for', () => {
    const online = { status: 'ONLINE', statusDetail: 'NONE' }
    const offline = { status: 'OFFLINE', statusDetail: 'COMMUNICATION_ERROR', description: 'No route to host' }
    const uninitialized = { status: 'UNINITIALIZED', statusDetail: 'NONE' }
    const transitions = [
      { timestamp: 100, from: online, to: offline },
      { timestamp: 100, from: offline, to: uninitialized },
      { timestamp: 200, from: uninitialized, to: online }
    ]
    expect(outageStatus({ start: 100, end: 200, cause: 'OWN', duration: 100 }, transitions)).toBe(offline)
    expect(statusText(offline)).toBe('COMMUNICATION_ERROR No route to host')
    expect(statusText(uninitialized)).toBe('UNINITIALIZED')
    expect(outageStatus({ start: 150, cause: 'OWN', duration: 50 }, transitions)).toBeUndefined()
  })
})

describe('describeMaintenanceWindow', () => {
  it('describes recurring windows', () => {
    const window = { label: 'Router', type: 'RECURRING' as const, time: '03:00', duration: 15 * 60_000 }
    expect(describeMaintenanceWindow({ ...window, days: [] }, 'en-GB')).toBe('Every day at 03:00 for 15m')
    expect(describeMaintenanceWindow({ ...window, days: ['FRIDAY', 'MONDAY'] }, 'en-GB')).toBe('Mon, Fri at 03:00 for 15m')
  })

  it('describes windows that happen once', () => {
    const start = new Date(2026, 10, 29, 10, 0).getTime()
    const end = new Date(2026, 10, 29, 12, 30).getTime()
    expect(describeMaintenanceWindow({ label: 'Upstream', type: 'ONCE', start, end }, 'en-GB')).toBe(
      '29/11/2026, 10:00 – 29/11/2026, 12:30'
    )
  })
})
