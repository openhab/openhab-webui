import type { RootUiComponent } from '@/api'

import { HOUSE_KINDS, HOUSE_PRIORITY, type HouseKind } from './house-status'
import { maybeMistypedLevel, parseAttentionRules } from './topbar-attention'
import { parseColorRules, parseValueMap, type Aggregate } from './topbar-eval'

/** The namespace and uid under which the bar is stored on the server, shared by every user and device. */
export const TOPBAR_NAMESPACE = 'ui:topbar'
export const TOPBAR_UID = 'topbar'

export type ChipKind = 'item' | 'semantic' | 'group' | 'expression'
export type ShowWhen = 'always' | 'nonzero' | 'known' | 'expression'
export type Audience = 'all' | 'users' | 'admins'
/** Who sees the bar: an audience, or nobody when the site does not use the bar. */
export type ShowTo = Audience | 'none'

/** One chip of the bar, as stored: the config of a `TopBarChip` component. Everything but the id and the kind is optional. */
export interface TopBarChip {
  id: string
  kind: ChipKind
  /** item: the Item whose state is shown. */
  item?: string
  /** semantic: one of the house kinds. */
  preset?: HouseKind
  /** group: the Group whose members are aggregated, how, and which members count. */
  group?: string
  /** A value the bar does not know is kept as typed and read as `count`. */
  aggregate?: Aggregate
  when?: string
  /** expression: a widget expression such as `=items.Ping.numericState`. */
  expression?: string
  icon?: string
  /** Names the chip in its list and for screen readers. */
  label?: string
  /** Short word after the value when there is room, such as "open". */
  word?: string
  decimals?: number
  unit?: string
  valueMap?: string[]
  /** Rules such as `> 100 : orange`; the first that matches picks the colour. */
  colorRules?: string[]
  /** Rules such as `> 0 : attention` or `OFFLINE : alert`; a chip that matches is highlighted and always stays on the bar; in the scrolling phone row it comes first. */
  attention?: string[]
  /** A value the bar does not know is kept as typed and read as the default of the kind. */
  showWhen?: ShowWhen
  showExpression?: string
  /** Kept first when the bar is narrow, and shown first in a phone row that scrolls: the lower the sooner. */
  priority?: number
  /** Who sees this chip, on top of who sees the bar; without it, or with a value the bar does not know, everyone who sees the bar. */
  audience?: Audience
  /** The standard action config of widgets. */
  [action: string]: unknown
}

export type ShowOn = 'home' | 'all'
export type PhoneOverflow = 'scroll' | 'more'

export interface TopBarDefinition {
  chips: TopBarChip[]
  /** Who sees the bar at all. */
  showTo?: ShowTo
  /** Where: on the Home page only, or also in the regular navbar of other pages when there is room. */
  showOn?: ShowOn
  /** What a phone does with chips that do not fit: scroll sideways, or fold them into a "+N" chip. */
  phoneOverflow?: PhoneOverflow
}

export const DEFAULT_SHOW_ON: ShowOn = 'all'
export const DEFAULT_PHONE_OVERFLOW: PhoneOverflow = 'scroll'
const isShowOn = (v: unknown): v is ShowOn => v === 'home' || v === 'all'
const isPhoneOverflow = (v: unknown): v is PhoneOverflow => v === 'scroll' || v === 'more'

export const DEFAULT_AUDIENCE: Audience = 'users'
const AUDIENCES: Audience[] = ['all', 'users', 'admins']

export const isAudience = (v: unknown): v is Audience => AUDIENCES.includes(v as Audience)
const isShowTo = (v: unknown): v is ShowTo => v === 'none' || isAudience(v)

/**
 * Whether a viewer is in the audience: everyone, whoever is logged in (or any visitor when the site has no login), administrators,
 * or nobody.
 */
export function inAudience(audience: ShowTo | undefined, viewer: { loggedIn: boolean; admin: boolean }): boolean {
  switch (audience ?? 'all') {
    case 'none':
      return false
    case 'admins':
      return viewer.admin
    case 'users':
      return viewer.loggedIn || viewer.admin
    default:
      return true
  }
}

const KINDS: ChipKind[] = ['item', 'semantic', 'group', 'expression']
const AGGREGATES: Aggregate[] = ['count', 'sum', 'avg', 'min', 'max']
const SHOW_WHEN: ShowWhen[] = ['always', 'nonzero', 'known', 'expression']
export const isAggregate = (v: unknown): v is Aggregate => AGGREGATES.includes(v as Aggregate)
export const isShowWhen = (v: unknown): v is ShowWhen => SHOW_WHEN.includes(v as ShowWhen)

const TEXT_FIELDS = ['item', 'group', 'when', 'expression', 'showExpression', 'icon', 'label', 'word', 'unit'] as const

export function newChipId(): string {
  return `c${Math.random().toString(36).slice(2, 8)}`
}

/** The chip a component stores, tolerant of what people write by hand in the code tab. */
export function chipFromConfig(config: Record<string, unknown> | undefined, index: number): TopBarChip {
  const c = { ...(config ?? {}) } as Record<string, unknown>
  const kind = KINDS.includes(c.kind as ChipKind) ? (c.kind as ChipKind) : 'item'
  const num = (v: unknown): number | undefined => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
    return Number.isFinite(n) ? n : undefined
  }
  const list = (v: unknown): string[] | undefined => {
    if (typeof v === 'string') return v ? [v] : undefined
    return Array.isArray(v) ? v.map(String).filter(Boolean) : undefined
  }
  const chip: TopBarChip = { ...c, id: typeof c.id === 'string' && c.id ? c.id : `chip-${index}`, kind }
  // YAML types an unquoted 20 or true as a number or boolean; anything else is not text and is ignored
  for (const key of TEXT_FIELDS) {
    const v = c[key]
    if (typeof v === 'number' || typeof v === 'boolean') chip[key] = String(v)
    else if (typeof v !== 'string') delete chip[key]
  }
  for (const key of ['decimals', 'priority'] as const) {
    const n = num(c[key])
    if (n === undefined) delete chip[key]
    else chip[key] = n
  }
  for (const key of ['valueMap', 'colorRules', 'attention'] as const) {
    const l = list(c[key])
    if (l?.length) chip[key] = l
    else delete chip[key]
  }
  // an unknown audience stays as typed, so that it is reported and not lost on the next save
  if (typeof c.audience === 'string' && c.audience.trim()) chip.audience = c.audience as Audience
  else delete chip.audience
  // an unknown way to combine or show rule stays as typed, so that a typo is not lost on the next save
  if (typeof c.aggregate === 'string' && c.aggregate.trim()) chip.aggregate = (c.aggregate === 'average' ? 'avg' : c.aggregate) as Aggregate
  else delete chip.aggregate
  if (typeof c.showWhen === 'string' && c.showWhen.trim()) chip.showWhen = c.showWhen as ShowWhen
  else delete chip.showWhen
  if (chip.kind === 'semantic' && !HOUSE_KINDS.some((k) => k.id === chip.preset)) delete chip.preset
  return chip
}

export function definitionFromComponent(
  component: (Pick<RootUiComponent, 'slots'> & { config?: Record<string, unknown> }) | null | undefined
): TopBarDefinition | null {
  const chips = component?.slots?.chips
  if (!Array.isArray(chips)) return null
  const { showTo, showOn, phoneOverflow } = component?.config ?? {}
  const seen = new Set<string>()
  return {
    chips: chips
      .filter((c) => c && typeof c === 'object')
      .map((c, i) => chipFromConfig(c.config as Record<string, unknown>, i))
      .map((chip) => {
        // a repeated id would make the chips one for removing, keying and measuring
        let id = chip.id
        while (seen.has(id)) id = newChipId()
        seen.add(id)
        return id === chip.id ? chip : { ...chip, id }
      }),
    ...(isShowTo(showTo) ? { showTo } : {}),
    ...(isShowOn(showOn) ? { showOn } : {}),
    ...(isPhoneOverflow(phoneOverflow) ? { phoneOverflow } : {})
  }
}

/** The component to store: empty values left out so the stored form stays readable in the code tab. */
export function componentFromDefinition(definition: TopBarDefinition): RootUiComponent {
  return {
    uid: TOPBAR_UID,
    component: 'TopBar',
    tags: [],
    config: {
      ...(definition.showTo && definition.showTo !== DEFAULT_AUDIENCE ? { showTo: definition.showTo } : {}),
      ...(definition.showOn && definition.showOn !== DEFAULT_SHOW_ON ? { showOn: definition.showOn } : {}),
      ...(definition.phoneOverflow && definition.phoneOverflow !== DEFAULT_PHONE_OVERFLOW
        ? { phoneOverflow: definition.phoneOverflow }
        : {})
    },
    slots: {
      chips: definition.chips.map((chip) => ({
        component: 'TopBarChip',
        config: Object.fromEntries(
          Object.entries(chip).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length))
        )
      }))
    }
  } as unknown as RootUiComponent
}

const semantic = (preset: HouseKind): TopBarChip => ({ id: `house-${preset}`, kind: 'semantic', preset })

export interface Preset {
  id: string
  chips: () => TopBarChip[]
}

export const PRESETS: Preset[] = [
  {
    id: 'house',
    chips: () => HOUSE_KINDS.map((k) => semantic(k.id))
  },
  {
    id: 'network',
    chips: () => [
      {
        id: newChipId(),
        kind: 'item',
        item: 'Internet_Online',
        icon: 'f7:wifi',
        label: 'Internet',
        valueMap: ['ON=Online', 'OFF=Offline', 'ONLINE=Online', 'OFFLINE=Offline'],
        colorRules: ['ON : green', 'ONLINE : green', 'OFF : red', 'OFFLINE : red'],
        attention: ['OFF', 'OFFLINE'],
        priority: 1
      },
      {
        id: newChipId(),
        kind: 'item',
        item: 'Ping_ms',
        icon: 'f7:waveform_path_ecg',
        label: 'Ping',
        word: 'ping',
        decimals: 0,
        colorRules: ['> 200 : red', '> 100 : orange', '>= 0 : green'],
        attention: ['> 100'],
        priority: 2
      },
      {
        id: newChipId(),
        kind: 'expression',
        expression:
          '=(items.Wan_Download_Mbps.numericState || 0).toFixed(0) + " / " + (items.Wan_Upload_Mbps.numericState || 0).toFixed(0) + " Mbit/s"',
        icon: 'f7:arrow_up_arrow_down',
        label: 'Internet traffic',
        priority: 3
      }
    ]
  }
]

export const defaultDefinition = (): TopBarDefinition => ({ chips: PRESETS[0].chips() })

/** The priority of a chip that has none set: presets by their rank, anything else after the attention-grabbing presets. */
export function priorityOf(chip: TopBarChip): number {
  if (typeof chip.priority === 'number') return chip.priority
  if (chip.kind === 'semantic' && chip.preset) return HOUSE_PRIORITY[chip.preset]
  return 8
}

export function newChip(kind: ChipKind = 'item'): TopBarChip {
  return { id: newChipId(), kind }
}

const SOURCE_FIELDS: Record<ChipKind, string[]> = {
  item: ['item'],
  semantic: ['preset'],
  group: ['group', 'aggregate', 'when'],
  expression: ['expression']
}

/** Drops the source fields of the other kinds, which the editor keeps hidden when the kind of a chip is changed. */
export function clearOtherSources(chip: TopBarChip): void {
  for (const [kind, fields] of Object.entries(SOURCE_FIELDS)) {
    if (kind !== chip.kind) for (const field of fields) delete chip[field]
  }
}

/** The bar to store: every chip tidied, and holding only the source fields of its own kind. */
export function definitionForSave(definition: TopBarDefinition): TopBarDefinition {
  return {
    showTo: definition.showTo,
    showOn: definition.showOn,
    phoneOverflow: definition.phoneOverflow,
    chips: definition.chips.map((c, i) => {
      const chip = chipFromConfig(c, i)
      clearOtherSources(chip)
      return chip
    })
  }
}

/**
 * What the bar skips in a chip: color rules, attention rules and state names as the parsers read them, and a way to combine, show
 * rule or audience it does not know. Apart from those, attention rules that are used but may hold a mistyped level.
 */
export function unusableEntries(chip: TopBarChip): { unused: string[]; mistyped: string[] } {
  const unusable = (entries: string[] | undefined, usable: (entry: string) => boolean): string[] =>
    (entries ?? []).filter((entry) => entry.trim() && !usable(entry))
  return {
    unused: [
      ...(chip.kind === 'group' && chip.aggregate !== undefined && !isAggregate(chip.aggregate)
        ? [`aggregate: ${String(chip.aggregate)}`]
        : []),
      ...(chip.showWhen !== undefined && !isShowWhen(chip.showWhen) ? [`showWhen: ${String(chip.showWhen)}`] : []),
      ...(chip.audience !== undefined && !isAudience(chip.audience) ? [`audience: ${String(chip.audience)}`] : []),
      ...unusable(chip.colorRules, (e) => parseColorRules([e]).length > 0),
      ...unusable(chip.attention, (e) => parseAttentionRules([e]).length > 0),
      ...unusable(chip.valueMap, (e) => parseValueMap([e]).size > 0)
    ],
    mistyped: (chip.attention ?? []).filter(maybeMistypedLevel)
  }
}
