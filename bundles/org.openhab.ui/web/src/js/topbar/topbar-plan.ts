import { BREAKPOINTS } from '@/js/constants/breakpoints'

import { orderChips, type AttentionLevel } from './topbar-attention'
import type { ShowOn } from './topbar-config'

/** What the planner needs to know of a chip to size it. */
export interface BarItem {
  key: string
  value: string
  /** Short word shown beside the value when everything fits with words. */
  word: string
  /** The lower, the sooner the chip is kept when the bar is narrow; chips of equal priority keep their order. */
  priority: number
  /** A chip that needs attention is never folded away. */
  level?: AttentionLevel
}

interface Metrics {
  icon: number
  gap: number
  char: number
  pad: number
}

const NORMAL: Metrics = { icon: 14, gap: 5, char: 7.6, pad: 18 }
const COMPACT: Metrics = { icon: 12, gap: 4, char: 6.9, pad: 14 }

/** Viewports narrower than this get the smaller chips. */
export const isCompact = (viewport: number): boolean => viewport < BREAKPOINTS.XS

/** Viewports narrower than this are phones: the chips scroll sideways, or fold into a "+N" chip. */
export const isPhone = (viewport: number): boolean => viewport < BREAKPOINTS.SM

export interface Placement {
  /** Drawn in the flow of a page, such as the preview. */
  inline: boolean
  /** The bar of the Home page. */
  home: boolean
  /** Whether the navbar is a large one that has not collapsed; null until it has been measured. */
  largeNavbar: boolean | null
  showOn: ShowOn
  viewport: number
}

/**
 * Whether the bar shows in its navbar. A large navbar has room for it at any width, a regular one (or a collapsed large
 * one) only from the width where the left panel shows. Pages other than Home carry it only on such wide screens.
 */
export function isPlaced(p: Placement): boolean {
  if (p.inline) return true
  if (p.largeNavbar === null) return false
  const wide = p.viewport >= BREAKPOINTS.MD
  if (p.home) return p.largeNavbar || wide
  return p.showOn === 'all' && wide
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

/** Which chips fit in `width` pixels: all of them, else the most important ones (always those that need attention) with a "+N" chip for the rest. */
export function planBar(items: readonly BarItem[], width: number, compact: boolean, measured?: MeasuredWidths): BarPlan {
  const m = compact ? COMPACT : NORMAL
  const all = new Set(items.map((i) => i.key))
  if (!items.length) return { keys: all, words: false, hidden: 0 }
  if (total(items, true, m, measured) <= width) return { keys: all, words: true, hidden: 0 }
  if (total(items, false, m, measured) <= width) return { keys: all, words: false, hidden: 0 }
  const ordered = orderChips(items)
  let kept = ordered.length
  const urgent = ordered.filter((i) => i.level && i.level !== 'info').length
  while (kept > urgent && total(ordered.slice(0, kept), false, m, measured) + m.gap + moreWidth(ordered.length - kept, m) > width) kept--
  const shown = ordered.slice(0, kept)
  if (!shown.length && moreWidth(ordered.length, m) > width) return { keys: new Set(), words: false, hidden: 0 }
  return { keys: new Set(shown.map((i) => i.key)), words: false, hidden: ordered.length - kept }
}
