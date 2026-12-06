import { isLightOn, isOnOrOpen } from '@/components/cards/glance/badge-states'

/** What a chip reads: the text of a state, the number in it when there is one, and the unit after the number. */
export interface Reading {
  text: string
  number: number | null
  unit: string
  /** The state as the server formats it (state description pattern), when it does. */
  display?: string
}

const UNKNOWN_STATES = new Set(['', '-', 'NULL', 'UNDEF'])

export const isUnknown = (text: string | undefined): boolean => text === undefined || UNKNOWN_STATES.has(text)

/** A number and its unit from a state such as "21.3 °C" or "12 ms"; null for anything else. */
export function parseQuantity(state: string | undefined): { value: number; unit: string } | null {
  if (isUnknown(state)) return null
  const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*(.*?)\s*$/.exec(state as string)
  if (!m) return null
  const value = Number.parseFloat(m[1].replace(',', '.'))
  return Number.isFinite(value) ? { value, unit: m[2] } : null
}

export function readState(state: string | undefined, display?: string): Reading {
  const text = state ?? ''
  const q = parseQuantity(text)
  return { text, number: q ? q.value : null, unit: q ? q.unit : '', display }
}

export type ConditionOp = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'contains' | 'between' | 'active' | 'any'

export interface Condition {
  op: ConditionOp
  value: string
  number: number | null
  /** Upper bound of a "between" range. */
  to: number | null
}

const OPERATORS = ['>=', '<=', '!=', '>', '<', '=']

/**
 * Reads a condition: `> 100`, `<= 20`, `= ONLINE`, `!= OFF`, `contains door`, `10..20`, `active` or `*`.
 * A bare word means equals. Returns null for an empty text.
 */
export function parseCondition(text: string | undefined): Condition | null {
  const t = (text ?? '').trim()
  if (!t) return null
  if (t === '*') return { op: 'any', value: '', number: null, to: null }
  if (t.toLowerCase() === 'active') return { op: 'active', value: '', number: null, to: null }
  const range = /^(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)$/.exec(t)
  if (range) return { op: 'between', value: t, number: Number.parseFloat(range[1]), to: Number.parseFloat(range[2]) }
  if (/^contains\s+/i.test(t)) return { op: 'contains', value: t.replace(/^contains\s+/i, '').trim(), number: null, to: null }
  const op = OPERATORS.find((o) => t.startsWith(o))
  const value = (op ? t.substring(op.length) : t).trim()
  const n = parseQuantity(value)
  const numeric = n && /^-?\d+(?:[.,]\d+)?$/.test(value) ? n.value : null
  return { op: (op as ConditionOp | undefined) ?? '=', value, number: numeric, to: null }
}

/** Whether a reading counts as on, open, unlocked or above zero. */
export function isActiveReading(r: Reading): boolean {
  if (isUnknown(r.text)) return false
  return isOnOrOpen(r.text) || r.text === 'UNLOCKED' || isLightOn(r.text) || (r.number !== null && r.number > 0)
}

export function matches(condition: Condition, r: Reading): boolean {
  switch (condition.op) {
    case 'any':
      return true
    case 'active':
      return isActiveReading(r)
    case 'between':
      return (
        r.number !== null && condition.number !== null && condition.to !== null && r.number >= condition.number && r.number <= condition.to
      )
    case 'contains':
      return r.text.toLowerCase().includes(condition.value.toLowerCase())
    case '=':
    case '!=': {
      const equal =
        condition.number !== null && r.number !== null
          ? r.number === condition.number
          : r.text.toLowerCase() === condition.value.toLowerCase()
      return condition.op === '=' ? equal : !equal
    }
    default: {
      if (r.number === null || condition.number === null) return false
      if (condition.op === '>') return r.number > condition.number
      if (condition.op === '>=') return r.number >= condition.number
      if (condition.op === '<') return r.number < condition.number
      return r.number <= condition.number
    }
  }
}

/** The colours of the framework, usable by name. Anything else has to be a CSS colour. */
export const COLOR_NAMES = [
  'red',
  'green',
  'blue',
  'pink',
  'yellow',
  'orange',
  'purple',
  'deeppurple',
  'lightblue',
  'teal',
  'lime',
  'deeporange',
  'gray'
]

const CSS_COLOR = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([0-9a-z.,%\s/-]+\))$/i

/** The colour as a CSS value, or undefined when it is neither a framework colour name nor a CSS colour. */
export function colorValue(color: string | undefined): string | undefined {
  const c = (color ?? '').trim().toLowerCase()
  if (COLOR_NAMES.includes(c)) return `var(--f7-color-${c})`
  return CSS_COLOR.test(c) ? c : undefined
}

export interface ColorRule {
  condition: Condition
  color: string
}

/** Rules such as `> 100 : orange` or `OFFLINE : red`, one per entry; the first that matches wins. Entries that do not parse are skipped. */
export function parseColorRules(entries: string[] | string | undefined): ColorRule[] {
  const list = Array.isArray(entries) ? entries : entries ? [entries] : []
  const rules: ColorRule[] = []
  for (const entry of list) {
    const at = entry.lastIndexOf(':')
    if (at < 0) continue
    const condition = parseCondition(entry.substring(0, at))
    const color = entry.substring(at + 1).trim()
    if (condition && colorValue(color)) rules.push({ condition, color })
  }
  return rules
}

export function pickColor(rules: ColorRule[], r: Reading): string | undefined {
  return rules.find((rule) => matches(rule.condition, r))?.color
}

/** Pairs such as `ON=Online`, one per entry, matched without regard to case. */
export function parseValueMap(entries: string[] | string | undefined): Map<string, string> {
  const list = Array.isArray(entries) ? entries : entries ? [entries] : []
  const map = new Map<string, string>()
  for (const entry of list) {
    const at = entry.indexOf('=')
    if (at > 0) map.set(entry.substring(0, at).trim().toLowerCase(), entry.substring(at + 1).trim())
  }
  return map
}

export interface FormatOptions {
  decimals?: number
  /** Replaces the unit of the state; an empty text removes it. */
  unit?: string
  /** A template with `{value}` and `{unit}`. */
  format?: string
  map?: Map<string, string>
}

const round = (n: number, decimals: number): string => (decimals >= 0 ? n.toFixed(Math.min(decimals, 8)) : String(n))

/** The text of a chip's value. */
export function formatReading(r: Reading, o: FormatOptions = {}): string {
  const mapped = o.map?.get(r.text.toLowerCase())
  if (mapped !== undefined) return mapped
  if (isUnknown(r.text)) return '–'
  if (r.number === null) return r.text
  const plain = o.decimals === undefined && o.unit === undefined && !o.format
  if (plain && r.display) return r.display
  const unit = o.unit ?? r.unit
  const number = round(r.number, o.decimals ?? -1)
  if (o.format) return o.format.replace(/\{value\}/g, number).replace(/\{unit\}/g, unit)
  return unit ? `${number} ${unit}` : number
}

export type Aggregate = 'count' | 'sum' | 'avg' | 'min' | 'max'

/** Count of the members that match (the active ones without a condition), or the sum, average, minimum or maximum of their numbers. */
export function aggregate(kind: Aggregate, readings: Reading[], when?: Condition | null): { number: number | null; unit: string } {
  if (kind === 'count') {
    const test: Condition = when ?? { op: 'active', value: '', number: null, to: null }
    return { number: readings.filter((r) => matches(test, r)).length, unit: '' }
  }
  const numeric = readings.filter((r) => r.number !== null && (!when || matches(when, r)))
  if (!numeric.length) return { number: null, unit: '' }
  const values = numeric.map((r) => r.number as number)
  const unit = numeric.find((r) => r.unit)?.unit ?? ''
  switch (kind) {
    case 'sum':
      return { number: values.reduce((a, b) => a + b, 0), unit }
    case 'avg':
      return { number: values.reduce((a, b) => a + b, 0) / values.length, unit }
    case 'min':
      return { number: Math.min(...values), unit }
    default:
      return { number: Math.max(...values), unit }
  }
}

/**
 * The Items a widget expression reads: `items.Name`, `items['Name']` and the `@`, `@@` and `#` shortcuts, plus the names the user
 * lists for anything built on the fly.
 */
export function extractItemNames(expression: string | undefined, extra: string[] | string | undefined = []): string[] {
  const names = new Set<string>()
  const text = expression ?? ''
  for (const m of text.matchAll(/\bitems\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g)) names.add(m[1])
  for (const m of text.matchAll(/\bitems\s*\[\s*(['"`])([^'"`]+)\1\s*\]/g)) names.add(m[2])
  for (const m of text.matchAll(/(?:@@?|#)\s*(['"`])([^'"`]+)\1/g)) names.add(m[2])
  for (const name of Array.isArray(extra) ? extra : (extra ?? '').split(',')) if (name.trim()) names.add(name.trim())
  return [...names]
}
