import { matches, parseCondition, type Condition, type Reading } from './topbar-eval'

export type AttentionLevel = 'info' | 'attention' | 'alert'

const RANK: Record<AttentionLevel, number> = { info: 0, attention: 1, alert: 2 }

export const isLevel = (v: unknown): v is AttentionLevel => v === 'info' || v === 'attention' || v === 'alert'
const levelRank = (level: AttentionLevel | undefined): number => RANK[level ?? 'info']

export interface AttentionRule {
  /** A condition on the reading, or a widget expression (starting with `=`) that is true when the chip needs attention. */
  test: Condition | string
  level: AttentionLevel
}

const NUMERIC_OPS = new Set(['>', '>=', '<', '<='])
const RANGE_START = /^-?\d+(?:[.,]\d+)?\s*\.\./

/** A condition no one can mean, such as `> 100 : red` read as a whole, where a level was mistyped: a threshold that is no number, or a broken range. */
function isMeaningless(text: string, condition: Condition): boolean {
  if (NUMERIC_OPS.has(condition.op)) return condition.number === null
  return condition.op !== 'between' && RANGE_START.test(text)
}

const WORD = /^[\p{L}\p{M}_-]+$/u

/**
 * Whether an entry is a `!=` rule without a level whose last part is a word, such as `!= ONLINE : Alarm`. The rule is kept and
 * compares with the whole text, which no state equals, so the chip always needs attention; the word may be a mistyped level.
 */
export function maybeMistypedLevel(entry: string): boolean {
  const at = entry.lastIndexOf(':')
  if (at < 0) return false
  const tail = entry.substring(at + 1).trim()
  if (!WORD.test(tail) || isLevel(tail.toLowerCase())) return false
  const text = entry.trim()
  if (text.startsWith('=') && !text.startsWith('==')) return false
  return parseCondition(text)?.op === '!='
}

/**
 * Rules such as `> 100 : attention`, `OFFLINE : alert`, `== ON : alert` or `=items.Alarm.state == "ON" : alert`, one per entry,
 * the first that matches wins. Without a level the rule means attention; `* : info` keeps a chip calm. Entries that do not parse
 * are skipped, and so are a comparison with a threshold that is no number and a range that does not parse, such as `> 100 : red`.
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
    // the expression evaluator cannot parse a leading `==`, so that is always a comparison
    if (text.startsWith('=') && !text.startsWith('==')) {
      rules.push({ test: text, level })
      continue
    }
    const condition = parseCondition(text)
    if (condition && !isMeaningless(text, condition)) rules.push({ test: condition, level })
  }
  return rules
}

/**
 * The level of the first rule that matches, else info. An expression that gives an error or nothing, such as `= OFFLINE`, which
 * reads a variable that does not exist, is taken as the comparison `= OFFLINE` instead.
 */
export function pickLevel(rules: AttentionRule[], reading: Reading, evaluate: (expression: string) => unknown): AttentionLevel {
  for (const { test, level } of rules) {
    if (typeof test === 'string') {
      const result = evaluate(test)
      if (result instanceof Error || result === undefined) {
        const condition = parseCondition(test)
        if (condition?.value && matches(condition, reading)) return level
      } else if (result && result !== 'false') return level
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
