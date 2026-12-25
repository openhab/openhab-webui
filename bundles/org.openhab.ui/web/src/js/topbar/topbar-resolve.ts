import { HOUSE_ATTENTION, HOUSE_KINDS, type HouseKind, type HouseSummary } from './house-status'
import { parseAttentionRules, pickLevel, type AttentionLevel } from './topbar-attention'
import { isAggregate, isAudience, isShowWhen, priorityOf, type Audience, type TopBarChip } from './topbar-config'
import {
  aggregate,
  colorValue,
  extractItemNames,
  formatReading,
  isUnknown,
  parseColorRules,
  parseCondition,
  parseValueMap,
  pickColor,
  readState,
  type Reading
} from './topbar-eval'

/** What a chip needs to know of the world, so that resolving stays free of stores and the DOM. */
export interface ResolveEnv {
  state: (name: string) => { state: string; displayState?: string } | undefined
  /** The names of the members of a Group; undefined until they are loaded. */
  members: (group: string) => string[] | undefined
  /** The counts of the house, or null while the semantic model is not needed or not there. */
  semantic: HouseSummary | null
  /** The result of a widget expression, or an Error. */
  evaluate: (chip: TopBarChip, expression: string) => unknown
  /** Whether the viewer is in the audience. */
  allowed: (audience: Audience | undefined) => boolean
  text: (key: string, params?: Record<string, unknown>, plural?: number) => string
}

export interface ResolvedChip {
  id: string
  kind: TopBarChip['kind']
  icon: string
  /** A CSS colour, or undefined for the neutral one. */
  color: string | undefined
  value: string
  word: string
  label: string
  aria: string
  level: AttentionLevel
  priority: number
  hidden: boolean
  error?: string
  chip: TopBarChip
}

/** The Items whose state decides a chip, so that only those are read from the server. */
export function namesOf(chip: TopBarChip, env: Pick<ResolveEnv, 'members'>, semanticNames: (kind: HouseKind) => string[]): string[] {
  const names: string[] = []
  switch (chip.kind) {
    case 'item':
      if (chip.item) names.push(chip.item)
      break
    case 'semantic':
      if (chip.preset) names.push(...semanticNames(chip.preset))
      break
    case 'group':
      if (chip.group) names.push(...(env.members(chip.group) ?? []))
      break
    case 'expression':
      names.push(...extractItemNames(chip.expression))
      break
  }
  if (chip.showWhen === 'expression') names.push(...extractItemNames(chip.showExpression))
  for (const rule of parseAttentionRules(chip.attention)) if (typeof rule.test === 'string') names.push(...extractItemNames(rule.test))
  return names
}

/** The Item or Group a chip names, by its kind; a field left over from another kind does not count. */
export function sourceName(chip: TopBarChip): string {
  return (chip.kind === 'item' ? chip.item : chip.kind === 'group' ? chip.group : '') || ''
}

const DEFAULT_ICON: Record<TopBarChip['kind'], string> = {
  item: 'f7:circle_fill',
  semantic: 'f7:circle_fill',
  group: 'f7:square_stack_3d_up',
  expression: 'f7:function'
}

/** The icon of a chip that has none set. */
export function chipIcon(chip: TopBarChip): string {
  const info = chip.kind === 'semantic' ? HOUSE_KINDS.find((k) => k.id === chip.preset) : undefined
  return chip.icon || (info ? `f7:${info.icon}` : DEFAULT_ICON[chip.kind])
}

/** The way to combine of a chip, or nothing when none is set or the bar does not know it. */
const aggregateOf = (chip: TopBarChip) => (isAggregate(chip.aggregate) ? chip.aggregate : undefined)

function readingOf(chip: TopBarChip, env: ResolveEnv): { reading: Reading; error?: string } {
  switch (chip.kind) {
    case 'semantic': {
      const info = HOUSE_KINDS.find((k) => k.id === chip.preset)
      if (!info || !env.semantic) return { reading: readState(undefined) }
      if (info.average) {
        const avg = info.id === 'temperature' ? env.semantic.temperature : env.semantic.humidity
        const unit = info.id === 'temperature' ? '°' : '%'
        return { reading: avg === null ? readState(undefined) : { text: String(avg), number: avg, unit } }
      }
      const count = env.semantic.active[info.id].length
      return { reading: { text: String(count), number: count, unit: '' } }
    }
    case 'group': {
      const names = chip.group ? env.members(chip.group) : undefined
      if (!names) return { reading: readState(undefined) }
      const readings = names.map((n) => {
        const s = env.state(n)
        return readState(s?.state, s?.displayState)
      })
      const result = aggregate(aggregateOf(chip) ?? 'count', readings, parseCondition(chip.when))
      const text = result.number === null ? '' : String(result.number)
      return { reading: { text, number: result.number, unit: result.unit } }
    }
    case 'expression': {
      if (!chip.expression) return { reading: readState(undefined) }
      const result = env.evaluate(chip, chip.expression)
      if (result instanceof Error) return { reading: readState(undefined), error: result.message }
      if (result === undefined || result === null) return { reading: readState(undefined) }
      if (typeof result === 'number')
        return { reading: { text: String(result), number: Number.isFinite(result) ? result : null, unit: '' } }
      if (typeof result === 'boolean') return { reading: { text: result ? 'true' : 'false', number: null, unit: '' } }
      return { reading: readState(typeof result === 'string' ? result : JSON.stringify(result)) }
    }
    default: {
      const s = chip.item ? env.state(chip.item) : undefined
      return { reading: readState(s?.state, s?.displayState) }
    }
  }
}

const LEVEL_COLOR: Partial<Record<AttentionLevel, string>> = { attention: 'var(--f7-color-orange)', alert: 'var(--f7-color-red)' }

function isHidden(chip: TopBarChip, reading: Reading, env: ResolveEnv): boolean {
  const rule =
    (isShowWhen(chip.showWhen) ? chip.showWhen : undefined) ??
    (chip.kind === 'semantic' ? (HOUSE_KINDS.find((k) => k.id === chip.preset)?.average ? 'known' : 'nonzero') : 'always')
  switch (rule) {
    case 'nonzero':
      return isUnknown(reading.text) || reading.number === 0
    case 'known':
      return isUnknown(reading.text)
    case 'expression': {
      if (!chip.showExpression) return false
      const result = env.evaluate(chip, chip.showExpression)
      if (result instanceof Error) return false
      return !result || result === 'false'
    }
    default:
      return false
  }
}

function isForbidden(chip: TopBarChip, env: ResolveEnv): boolean {
  return !env.allowed(isAudience(chip.audience) ? chip.audience : undefined)
}

export function resolveChip(chip: TopBarChip, env: ResolveEnv): ResolvedChip {
  const { reading, error } = readingOf(chip, env)
  const info = chip.kind === 'semantic' ? HOUSE_KINDS.find((k) => k.id === chip.preset) : undefined
  const decimals =
    chip.decimals ??
    (info?.id === 'temperature' ? 1 : info?.id === 'humidity' ? 0 : chip.kind === 'group' && aggregateOf(chip) === 'count' ? 0 : undefined)
  // without decimals of its own a sum or an average would show every digit of the division
  const short = chip.kind === 'group' && (aggregateOf(chip) === 'sum' || aggregateOf(chip) === 'avg')
  let value = formatReading(reading, { decimals, short, unit: chip.unit, map: parseValueMap(chip.valueMap) })
  if (info?.id === 'temperature' && reading.number !== null && chip.unit === undefined) value = `${reading.number.toFixed(decimals ?? 1)}°`
  if (info?.id === 'humidity' && reading.number !== null && chip.unit === undefined) value = `${reading.number.toFixed(decimals ?? 0)}%`
  if (error) value = '!'
  const picked = pickColor(parseColorRules(chip.colorRules), reading)
  const rules = parseAttentionRules(chip.attention)
  // a count of a house kind has its own meaning unless the chip sets rules
  const level = rules.length
    ? pickLevel(rules, reading, (expression) => env.evaluate(chip, expression))
    : (info && (reading.number ?? 0) > 0 && HOUSE_ATTENTION[info.id]) || 'info'
  const color = LEVEL_COLOR[level] ?? colorValue(picked) ?? (info ? `var(--f7-color-${info.tone})` : undefined)
  const label = chip.label || (info ? env.text(`topbar.kind.${info.id}.title`) : sourceName(chip))
  const word = chip.word ?? (info && !info.average ? env.text(`topbar.kind.${info.id}.word`) : '')
  const said = error ?? [value, word].filter(Boolean).join(' ')
  const aria = [label ? `${label}: ${said}` : said, level === 'info' ? '' : env.text(`topbar.level.${level}`)].filter(Boolean).join(', ')
  return {
    id: chip.id,
    kind: chip.kind,
    icon: chipIcon(chip),
    color,
    value,
    word,
    label,
    aria,
    level,
    priority: priorityOf(chip),
    hidden: isForbidden(chip, env) || (level === 'info' && isHidden(chip, reading, env)),
    error,
    chip
  }
}

export const resolveChips = (chips: TopBarChip[], env: ResolveEnv): ResolvedChip[] =>
  chips.map((c) => resolveChip(c, env)).filter((c) => !c.hidden)
