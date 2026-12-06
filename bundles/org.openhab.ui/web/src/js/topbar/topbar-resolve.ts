import { HOUSE_KINDS, type HouseKind, type HouseSummary } from './house-status'
import { priorityOf, type Audience, type TopBarChip } from './topbar-config'
import {
  aggregate,
  colorValue,
  extractItemNames,
  formatReading,
  isUnknown,
  parseColorRules,
  parseCondition,
  parseQuantity,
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
  /** Whether the server refused the viewer this Item or Group. */
  denied: (name: string) => boolean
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
      names.push(...extractItemNames(chip.expression, chip.trackItems))
      break
  }
  if (chip.showWhen === 'expression') names.push(...extractItemNames(chip.showExpression, chip.trackItems))
  return names
}

const DEFAULT_ICON: Record<TopBarChip['kind'], string> = {
  item: 'f7:circle_fill',
  semantic: 'f7:circle_fill',
  group: 'f7:square_stack_3d_up',
  expression: 'f7:function'
}

function readingOf(
  chip: TopBarChip,
  env: ResolveEnv
): { reading: Reading; error?: string; tone?: string; icon?: string; averageUnit?: string } {
  switch (chip.kind) {
    case 'semantic': {
      const info = HOUSE_KINDS.find((k) => k.id === chip.preset)
      if (!info || !env.semantic) return { reading: readState(undefined) }
      if (info.average) {
        const avg = info.id === 'temperature' ? env.semantic.temperature : env.semantic.humidity
        const unit = info.id === 'temperature' ? '°' : '%'
        return {
          reading: avg === null ? readState(undefined) : { text: String(avg), number: avg, unit },
          tone: info.tone,
          icon: `f7:${info.icon}`
        }
      }
      const count = env.semantic.active[info.id].length
      return { reading: { text: String(count), number: count, unit: '' }, tone: info.tone, icon: `f7:${info.icon}` }
    }
    case 'group': {
      const names = chip.group ? env.members(chip.group) : undefined
      if (!names) return { reading: readState(undefined) }
      const readings = names.map((n) => {
        const s = env.state(n)
        return readState(s?.state, s?.displayState)
      })
      const result = aggregate(chip.aggregate ?? 'count', readings, parseCondition(chip.when))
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
      const text = typeof result === 'string' ? result : JSON.stringify(result)
      const q = parseQuantity(text)
      return { reading: { text, number: q && /^\s*-?\d+(?:[.,]\d+)?\s*\S*\s*$/.test(text) ? q.value : null, unit: q ? q.unit : '' } }
    }
    default: {
      const s = chip.item ? env.state(chip.item) : undefined
      return { reading: readState(s?.state, s?.displayState) }
    }
  }
}

function isHidden(chip: TopBarChip, reading: Reading, env: ResolveEnv): boolean {
  const rule =
    chip.showWhen ?? (chip.kind === 'semantic' ? (HOUSE_KINDS.find((k) => k.id === chip.preset)?.average ? 'known' : 'nonzero') : 'always')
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

/** A chip that reads something the viewer may not read is not shown, without a word about it. */
function isForbidden(chip: TopBarChip, env: ResolveEnv): boolean {
  if (!env.allowed(chip.audience)) return true
  if (chip.kind === 'item') return !!chip.item && env.denied(chip.item)
  if (chip.kind === 'group') return !!chip.group && env.denied(chip.group)
  if (chip.kind === 'expression') return extractItemNames(chip.expression, chip.trackItems).some(env.denied)
  return false
}

export function resolveChip(chip: TopBarChip, env: ResolveEnv): ResolvedChip {
  const { reading, error, tone, icon } = readingOf(chip, env)
  const info = chip.kind === 'semantic' ? HOUSE_KINDS.find((k) => k.id === chip.preset) : undefined
  const decimals =
    chip.decimals ??
    (info?.id === 'temperature' ? 1 : info?.id === 'humidity' ? 0 : chip.kind === 'group' && chip.aggregate === 'count' ? 0 : undefined)
  let value = formatReading(reading, { decimals, unit: chip.unit, format: chip.format, map: parseValueMap(chip.valueMap) })
  if (info?.id === 'temperature' && reading.number !== null && chip.unit === undefined && !chip.format)
    value = `${reading.number.toFixed(decimals ?? 1)}°`
  if (info?.id === 'humidity' && reading.number !== null && chip.unit === undefined && !chip.format)
    value = `${reading.number.toFixed(decimals ?? 0)}%`
  if (error) value = '!'
  const picked = pickColor(parseColorRules(chip.colorRules), reading)
  const color = colorValue(picked) ?? colorValue(chip.color) ?? (tone ? `var(--f7-color-${tone})` : undefined)
  const label = chip.label || (info ? env.text(`topbar.kind.${info.id}.title`) : chip.item || chip.group || '')
  const word = chip.word ?? (info && !info.average ? env.text(`topbar.kind.${info.id}.word`) : '')
  let aria: string
  if (error) aria = `${label}: ${error}`
  else if (info && !chip.label) {
    const count = reading.number ?? 0
    aria = env.text(`topbar.kind.${info.id}.aria`, { n: count, value }, count)
  } else aria = label ? `${label}: ${value}` : value
  return {
    id: chip.id,
    kind: chip.kind,
    icon: chip.icon || icon || DEFAULT_ICON[chip.kind],
    color,
    value,
    word,
    label,
    aria,
    priority: priorityOf(chip),
    hidden: isForbidden(chip, env) || isHidden(chip, reading, env),
    error,
    chip
  }
}

export const resolveChips = (chips: TopBarChip[], env: ResolveEnv): ResolvedChip[] =>
  chips.map((c) => resolveChip(c, env)).filter((c) => !c.hidden)
