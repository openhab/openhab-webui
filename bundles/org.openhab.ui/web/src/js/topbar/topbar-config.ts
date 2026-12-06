import type { RootUiComponent } from '@/api'

import { HOUSE_KINDS, HOUSE_PRIORITY, type HouseKind } from './house-status'

/** The namespace and uid under which the bar is stored on the server, shared by every user and device. */
export const TOPBAR_NAMESPACE = 'ui:topbar'
export const TOPBAR_UID = 'topbar'

export type ChipKind = 'item' | 'semantic' | 'group' | 'expression'
export type ShowWhen = 'always' | 'nonzero' | 'known' | 'expression'
export type Audience = 'all' | 'users' | 'admins'
export type GroupAggregate = 'count' | 'sum' | 'avg' | 'min' | 'max'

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
  aggregate?: GroupAggregate
  when?: string
  /** expression: a widget expression such as `=items.Ping.numericState`, and Items it reads that cannot be found in its text. */
  expression?: string
  trackItems?: string[]
  icon?: string
  /** Names the chip in its list and for screen readers. */
  label?: string
  /** Short word after the value when there is room, such as "open". */
  word?: string
  decimals?: number
  unit?: string
  format?: string
  valueMap?: string[]
  /** Rules such as `> 100 : orange`; the first that matches picks the colour. */
  colorRules?: string[]
  color?: string
  showWhen?: ShowWhen
  showExpression?: string
  /** Kept first when the bar is narrow, and shown first on a phone: the lower the sooner. */
  priority?: number
  /** On a phone, before every chip that is not pinned. */
  phoneFirst?: boolean
  /** Who sees this chip, on top of who sees the bar; without it everyone who sees the bar. */
  audience?: Audience
  /** The standard action config of widgets. */
  [action: string]: unknown
}

export type ShowOn = 'home' | 'all'
export type PhoneOverflow = 'scroll' | 'more'

export interface TopBarDefinition {
  chips: TopBarChip[]
  /** Who sees the bar at all. */
  showTo?: Audience
  /** Where: on the Home page only, or also in the regular navbar of other pages when there is room. */
  showOn?: ShowOn
  /** What a phone does with chips that do not fit: scroll sideways, or fold them into a "+N" chip. */
  phoneOverflow?: PhoneOverflow
}

export const DEFAULT_SHOW_ON: ShowOn = 'all'
export const DEFAULT_PHONE_OVERFLOW: PhoneOverflow = 'scroll'
export const isShowOn = (v: unknown): v is ShowOn => v === 'home' || v === 'all'
export const isPhoneOverflow = (v: unknown): v is PhoneOverflow => v === 'scroll' || v === 'more'

export const DEFAULT_AUDIENCE: Audience = 'users'
const AUDIENCES: Audience[] = ['all', 'users', 'admins']

export const isAudience = (v: unknown): v is Audience => AUDIENCES.includes(v as Audience)

/** Whether a viewer is in the audience: everyone, whoever is logged in (or any visitor when the site has no login), or administrators. */
export function inAudience(audience: Audience | undefined, viewer: { loggedIn: boolean; admin: boolean }): boolean {
  switch (audience ?? 'all') {
    case 'admins':
      return viewer.admin
    case 'users':
      return viewer.loggedIn || viewer.admin
    default:
      return true
  }
}

const KINDS: ChipKind[] = ['item', 'semantic', 'group', 'expression']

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
    if (Array.isArray(v)) return v.map(String).filter(Boolean)
    if (typeof v === 'string' && v.trim())
      return v
        .split(/\r?\n|;/)
        .map((s) => s.trim())
        .filter(Boolean)
    return undefined
  }
  const chip: TopBarChip = { ...c, id: typeof c.id === 'string' && c.id ? c.id : `chip-${index}`, kind }
  for (const key of ['decimals', 'priority'] as const) {
    const n = num(c[key])
    if (n === undefined) delete chip[key]
    else chip[key] = n
  }
  for (const key of ['valueMap', 'colorRules', 'trackItems'] as const) {
    const l = list(c[key])
    if (l?.length) chip[key] = l
    else delete chip[key]
  }
  if (chip.audience !== undefined && !isAudience(chip.audience)) delete chip.audience
  if (c.phoneFirst === true || c.phoneFirst === 'true') chip.phoneFirst = true
  else delete chip.phoneFirst
  if (chip.kind === 'semantic' && !HOUSE_KINDS.some((k) => k.id === chip.preset)) delete chip.preset
  return chip
}

export function definitionFromComponent(
  component: (Pick<RootUiComponent, 'slots'> & { config?: Record<string, unknown> }) | null | undefined
): TopBarDefinition | null {
  const chips = component?.slots?.chips
  if (!Array.isArray(chips)) return null
  const { showTo, showOn, phoneOverflow } = component?.config ?? {}
  return {
    chips: chips.filter((c) => c && typeof c === 'object').map((c, i) => chipFromConfig(c.config as Record<string, unknown>, i)),
    ...(isAudience(showTo) ? { showTo } : {}),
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
  label: string
  description: string
  chips: () => TopBarChip[]
}

/** What the bar shows until someone sets it up: the counts of the house. */
export const HOUSE_PRESET_KINDS: HouseKind[] = HOUSE_KINDS.map((k) => k.id).filter((id) => id !== 'presence')

export const PRESETS: Preset[] = [
  {
    id: 'house',
    label: 'House status',
    description: 'Lights on, windows, doors, gates and locks open, alarms, low batteries, plugs, airco, heating, temperature and humidity',
    chips: () => HOUSE_PRESET_KINDS.map(semantic)
  },
  {
    id: 'network',
    label: 'Network',
    description: 'Internet online, ping and traffic: replace the Item names with yours',
    chips: () => [
      {
        id: newChipId(),
        kind: 'item',
        item: 'Internet_Online',
        icon: 'f7:wifi',
        label: 'Internet',
        valueMap: ['ON=Online', 'OFF=Offline', 'ONLINE=Online', 'OFFLINE=Offline'],
        colorRules: ['ON : green', 'ONLINE : green', 'OFF : red', 'OFFLINE : red'],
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
