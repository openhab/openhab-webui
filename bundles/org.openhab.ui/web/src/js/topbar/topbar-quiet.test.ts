import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createStateThrottle, layoutSignature, stableChips, stablePlan } from './topbar-quiet'
import type { ResolvedChip } from './topbar-resolve'

// the definition of a chip is one object while the bar is not edited
const config = {} as never

function chip(id: string, value: string, extra: Partial<ResolvedChip> = {}): ResolvedChip {
  return {
    id,
    kind: 'item',
    icon: 'f7:bolt',
    color: undefined,
    value,
    word: '',
    label: id,
    aria: id,
    level: 'info',
    priority: 0,
    hidden: false,
    chip: config,
    ...extra
  }
}

describe('state throttle', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('applies the first state at once and a burst once per second', () => {
    const apply = vi.fn()
    const t = createStateThrottle<string>(apply, { now: () => Date.now() })
    t.push('A', '1')
    expect(apply).toHaveBeenCalledTimes(1)
    for (let i = 2; i <= 9; i++) {
      vi.advanceTimersByTime(100)
      t.push('A', String(i))
    }
    expect(apply).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(200)
    expect(apply).toHaveBeenCalledTimes(2)
    expect(apply).toHaveBeenLastCalledWith('A', '9')
    t.dispose()
  })

  it('keeps the Items apart', () => {
    const apply = vi.fn()
    const t = createStateThrottle<string>(apply, { now: () => Date.now() })
    t.push('A', '1')
    t.push('B', '1')
    expect(apply).toHaveBeenCalledTimes(2)
    t.dispose()
  })

  it('applies nothing while paused, and the latest state on flush', () => {
    let paused = true
    const apply = vi.fn()
    const t = createStateThrottle<string>(apply, { now: () => Date.now(), paused: () => paused })
    t.push('A', '1')
    t.push('A', '2')
    vi.advanceTimersByTime(10000)
    expect(apply).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    paused = false
    t.flush()
    expect(apply).toHaveBeenCalledTimes(1)
    expect(apply).toHaveBeenCalledWith('A', '2')
    t.dispose()
  })

  it('leaves no timer behind', () => {
    const t = createStateThrottle<string>(vi.fn(), { now: () => Date.now() })
    t.push('A', '1')
    t.push('A', '2')
    t.dispose()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('stable chips', () => {
  it('returns the old list when nothing changed', () => {
    const before = [chip('a', '1 kW'), chip('b', '2')]
    expect(stableChips(before, [chip('a', '1 kW'), chip('b', '2')])).toBe(before)
  })
  it('keeps the objects of the chips that did not change', () => {
    const before = [chip('a', '1 kW'), chip('b', '2')]
    const next = stableChips(before, [chip('a', '1 kW'), chip('b', '3')])
    expect(next).not.toBe(before)
    expect(next[0]).toBe(before[0])
    expect(next[1].value).toBe('3')
  })
  it('sees a colour or an icon change', () => {
    const before = [chip('a', '1')]
    expect(stableChips(before, [chip('a', '1', { color: 'red' })])[0].color).toBe('red')
  })
  it('sees a chip that comes or goes', () => {
    const before = [chip('a', '1')]
    expect(stableChips(before, [chip('a', '1'), chip('b', '1')])).toHaveLength(2)
    expect(stableChips(before, [])).toHaveLength(0)
  })
})

describe('layout signature and plan', () => {
  const never = () => false
  it('does not change with a new value of the same length', () => {
    expect(layoutSignature([chip('a', '1.2 kW')], never)).toBe(layoutSignature([chip('a', '3.4 kW')], never))
  })
  it('changes when a value gets longer or a chip is icon-only', () => {
    expect(layoutSignature([chip('a', '9 kW')], never)).not.toBe(layoutSignature([chip('a', '10 kW')], never))
    expect(layoutSignature([chip('a', 'Online')], never)).not.toBe(layoutSignature([chip('a', 'Online')], () => true))
  })
  it('keeps the plan object while the same chips are shown', () => {
    const a = { keys: new Set(['x', 'y']), words: false, hidden: 1 }
    expect(stablePlan(a, { keys: new Set(['y', 'x']), words: false, hidden: 1 })).toBe(a)
    const b = { keys: new Set(['x']), words: false, hidden: 2 }
    expect(stablePlan(a, b)).toBe(b)
    expect(stablePlan(null, b)).toBe(b)
  })
})
