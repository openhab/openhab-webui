import type { ResolvedChip } from './topbar-resolve'

/** At most one visual update per Item and second: Modbus Items can report several times a second. */
export const STATE_THROTTLE_MS = 1000

export interface StateThrottle<T> {
  /** Takes a state: applied now when the Item has been quiet for the interval, otherwise kept (the latest wins) for later. */
  push: (name: string, state: T) => void
  /** Applies what is waiting; used when the page comes back to the foreground. */
  flush: () => void
  /** Drops everything that is waiting and stops the timer. */
  dispose: () => void
}

/**
 * Coalesces the state updates of the Items behind the bar. Each Item is applied at most once per `interval`; a state that
 * arrives sooner replaces the waiting one and is applied when the interval is over. While `paused()` nothing is applied
 * and nothing is timed: the latest state of each Item waits for `flush`.
 */
export function createStateThrottle<T>(
  apply: (name: string, state: T) => void,
  options: { interval?: number; now?: () => number; paused?: () => boolean } = {}
): StateThrottle<T> {
  const interval = options.interval ?? STATE_THROTTLE_MS
  const now = options.now ?? Date.now
  const paused = options.paused ?? (() => false)
  const lastApplied = new Map<string, number>()
  const waiting = new Map<string, T>()
  let timer: ReturnType<typeof setTimeout> | null = null

  function arm(): void {
    if (timer || paused() || !waiting.size) return
    let due = Infinity
    for (const name of waiting.keys()) due = Math.min(due, (lastApplied.get(name) ?? 0) + interval)
    timer = setTimeout(
      () => {
        timer = null
        run(false)
      },
      Math.max(0, due - now())
    )
  }

  function run(force: boolean): void {
    if (paused() && !force) return
    const at = now()
    for (const [name, state] of [...waiting]) {
      if (force || at - (lastApplied.get(name) ?? 0) >= interval) {
        waiting.delete(name)
        lastApplied.set(name, at)
        apply(name, state)
      }
    }
    arm()
  }

  return {
    push(name, state) {
      waiting.set(name, state)
      run(false)
    },
    flush() {
      if (timer) clearTimeout(timer)
      timer = null
      run(true)
    },
    dispose() {
      if (timer) clearTimeout(timer)
      timer = null
      waiting.clear()
      lastApplied.clear()
    }
  }
}

function sameChip(a: ResolvedChip, b: ResolvedChip): boolean {
  return (
    a.id === b.id &&
    a.chip === b.chip &&
    a.kind === b.kind &&
    a.icon === b.icon &&
    a.color === b.color &&
    a.value === b.value &&
    a.word === b.word &&
    a.label === b.label &&
    a.aria === b.aria &&
    a.priority === b.priority &&
    a.hidden === b.hidden &&
    a.error === b.error
  )
}

/**
 * The chips of the last pass where nothing changed, so that a refresh that brings the same chips redraws nothing. A chip
 * that did not change keeps its object; the list is the old one when no chip changed.
 */
export function stableChips(previous: readonly ResolvedChip[], next: readonly ResolvedChip[]): readonly ResolvedChip[] {
  const byId = new Map(previous.map((c) => [c.id, c]))
  let same = previous.length === next.length
  const merged = next.map((chip, at) => {
    const before = byId.get(chip.id)
    const keep = before && sameChip(before, chip) ? before : chip
    if (previous[at] !== keep) same = false
    return keep
  })
  return same ? previous : merged
}

/**
 * What the layout of the bar depends on: the chips, their order, and the length of each value and word. A new value of the
 * same length does not change it, so the chips are not measured again for it.
 */
export function layoutSignature(chips: readonly ResolvedChip[], iconOnly: (chip: ResolvedChip) => boolean): string {
  return chips.map((c) => `${c.id}:${c.value.length}:${c.word.length}:${iconOnly(c) ? 1 : 0}:${c.icon}`).join('|')
}

export interface PlanLike {
  keys: ReadonlySet<string>
  words: boolean
  hidden: number
}

/** The previous plan when the new one is the same, so that nothing that follows the plan is laid out again. */
export function stablePlan<T extends PlanLike>(previous: T | null, next: T): T {
  if (!previous || previous.words !== next.words || previous.hidden !== next.hidden || previous.keys.size !== next.keys.size) return next
  for (const key of next.keys) if (!previous.keys.has(key)) return next
  return previous
}
