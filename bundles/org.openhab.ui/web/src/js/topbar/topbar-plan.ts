/** What the planner needs to know of a chip to size it. */
export interface BarItem {
  key: string
  value: string
  /** Short word shown beside the value when everything fits with words. */
  word: string
  /** The lower, the sooner the chip is kept when the bar is narrow; chips of equal priority keep their order. */
  priority: number
  /** Kept ahead of every other chip on a phone, whatever its priority. */
  pinned?: boolean
}

interface Metrics {
  icon: number
  gap: number
  char: number
  pad: number
}

const NORMAL: Metrics = { icon: 14, gap: 6, char: 7.6, pad: 18 }
const COMPACT: Metrics = { icon: 12, gap: 4, char: 6.9, pad: 14 }

/** Viewports narrower than this get the smaller chips. */
export const COMPACT_BELOW_PX = 520

export const isCompact = (viewport: number): boolean => viewport < COMPACT_BELOW_PX

/** Viewports narrower than this are phones: the chips scroll sideways, or fold into a "+N" chip. */
export const PHONE_BELOW_PX = 768

export const isPhone = (viewport: number): boolean => viewport < PHONE_BELOW_PX

/** Regular navbars carry the bar only from this viewport width on. */
export const REGULAR_NAVBAR_FROM_PX = 1024

/** What a phone shows first, and what stays when the bar is short of room: pinned chips, then the lowest priority number, then the order of setup. */
export function phoneOrder<T extends { priority: number; pinned?: boolean }>(items: readonly T[]): T[] {
  return items
    .map((item, at) => ({ item, at }))
    .sort((a, b) => Number(!!b.item.pinned) - Number(!!a.item.pinned) || a.item.priority - b.item.priority || a.at - b.at)
    .map((e) => e.item)
}

/** A value without a digit, such as "Online": on a phone its chip shows the icon alone. */
export const isTextual = (value: string): boolean => value.trim() !== '' && !/\d/.test(value)

/** Real widths of the chips without their word, as laid out, by key. Chips without one are estimated. */
export type MeasuredWidths = Readonly<Record<string, number>>

function itemWidth(item: BarItem, words: boolean, m: Metrics, measured?: MeasuredWidths): number {
  const extra = words && item.word ? (item.word.length + 1) * m.char : 0
  const real = measured?.[item.key]
  if (real !== undefined && real > 0) return real + extra
  return m.icon + (item.value.length + (words && item.word ? item.word.length + 1 : 0)) * m.char + m.pad
}

function total(items: readonly BarItem[], words: boolean, m: Metrics, measured?: MeasuredWidths): number {
  return items.reduce((sum, item) => sum + itemWidth(item, words, m, measured), 0) + Math.max(0, items.length - 1) * m.gap
}

const moreWidth = (count: number, m: Metrics): number => `+${count}`.length * m.char + m.pad

export interface BarPlan {
  /** Keys to show. */
  keys: Set<string>
  words: boolean
  /** How many chips were dropped, shown as a "+N" chip. */
  hidden: number
}

/** Which chips fit in `width` pixels: all of them, else the most important ones with a "+N" chip for the rest. No scrolling. */
export function planBar(items: readonly BarItem[], width: number, compact: boolean, measured?: MeasuredWidths): BarPlan {
  const m = compact ? COMPACT : NORMAL
  const all = new Set(items.map((i) => i.key))
  if (!items.length) return { keys: all, words: false, hidden: 0 }
  if (total(items, true, m, measured) <= width) return { keys: all, words: true, hidden: 0 }
  if (total(items, false, m, measured) <= width) return { keys: all, words: false, hidden: 0 }
  const ordered = phoneOrder(items)
  let kept = ordered.length
  while (kept > 0 && total(ordered.slice(0, kept), false, m, measured) + m.gap + moreWidth(ordered.length - kept, m) > width) kept--
  const shown = ordered.slice(0, kept)
  if (!shown.length && moreWidth(ordered.length, m) > width) return { keys: new Set(), words: false, hidden: 0 }
  return { keys: new Set(shown.map((i) => i.key)), words: false, hidden: ordered.length - kept }
}
