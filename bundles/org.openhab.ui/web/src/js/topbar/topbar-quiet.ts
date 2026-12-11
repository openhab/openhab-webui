import type { ResolvedChip } from './topbar-resolve'

/** At most one visual update per Item and second: Modbus Items can report several times a second. */
export const STATE_THROTTLE_MS = 1000

export interface StateThrottle<T> {
  push: (name: string, state: T) => void
  /** Applies what is waiting, for when the page comes back to the foreground. */
  flush: () => void
  dispose: () => void
}

/** Applies each Item's state at most once per `interval`; a state that arrives sooner replaces the waiting one. Nothing is applied while `paused()`. */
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

const plain = (chip: ResolvedChip): string => JSON.stringify({ ...chip, chip: null })
const sameChip = (a: ResolvedChip, b: ResolvedChip): boolean => a.chip === b.chip && plain(a) === plain(b)

/** Keeps the old chip objects, and the old list when nothing changed, so that a refresh with the same chips redraws nothing. */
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

/** What the layout depends on: the chips and the length of each value and word, so that a new value of the same length is not measured again. */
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
