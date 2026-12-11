import { matches, parseCondition, type Condition, type Reading } from './topbar-eval'

export type AttentionLevel = 'info' | 'attention' | 'alert'

const RANK: Record<AttentionLevel, number> = { info: 0, attention: 1, alert: 2 }

export const isLevel = (v: unknown): v is AttentionLevel => typeof v === 'string' && v in RANK
export const levelRank = (level: AttentionLevel | undefined): number => RANK[level ?? 'info']

export interface AttentionRule {
  /** A condition on the reading, or a widget expression (starting with `=`) that is true when the chip needs attention. */
  test: Condition | string
  level: AttentionLevel
}

/**
 * Rules such as `> 100 : attention`, `OFFLINE : alert` or `=items.Alarm.state == "ON" : alert`, one per entry, the first that
 * matches wins. Without a level the rule means attention; `* : info` keeps a chip calm. Entries that do not parse are skipped.
 */
export function parseAttentionRules(entries: string[] | undefined): AttentionRule[] {
  const rules: AttentionRule[] = []
  for (const entry of entries ?? []) {
    const at = entry.lastIndexOf(':')
    const tail =
      at < 0
        ? ''
        : entry
            .substring(at + 1)
            .trim()
            .toLowerCase()
    const level = isLevel(tail) ? tail : 'attention'
    const text = (isLevel(tail) ? entry.substring(0, at) : entry).trim()
    const test = text.startsWith('=') ? text : parseCondition(text)
    if (test) rules.push({ test, level })
  }
  return rules
}

export function pickLevel(rules: AttentionRule[], reading: Reading, evaluate: (expression: string) => unknown): AttentionLevel {
  for (const { test, level } of rules) {
    if (typeof test === 'string') {
      const result = evaluate(test)
      if (!(result instanceof Error) && result && result !== 'false') return level
    } else if (matches(test, reading)) return level
  }
  return 'info'
}

/** What a phone shows first, and what stays when the bar is short of room: alerts, then attention, the lowest priority number, then the order of setup. */
export function orderChips<T extends { priority: number; level?: AttentionLevel }>(items: readonly T[]): T[] {
  return items
    .map((item, at) => ({ item, at }))
    .sort((a, b) => levelRank(b.item.level) - levelRank(a.item.level) || a.item.priority - b.item.priority || a.at - b.at)
    .map((e) => e.item)
}
