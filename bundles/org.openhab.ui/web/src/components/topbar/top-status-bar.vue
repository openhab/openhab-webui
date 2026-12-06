<template>
  <div
    ref="root"
    class="top-status-bar"
    :class="{ 'top-status-bar-inline': inline, 'top-status-bar-compact': compact }"
    data-top-bar-strip
    :style="boxStyle">
    <span v-if="shown.length || plan.hidden" class="top-bar-chips" role="group" :aria-label="$t('topbar.label')">
      <button
        v-for="chip in shown"
        :key="chip.id"
        type="button"
        class="top-bar-chip"
        :class="{ 'top-bar-chip-colored': chip.color }"
        :style="chip.color ? { '--chip-color': chip.color } : undefined"
        :aria-label="chip.aria"
        :title="chip.aria"
        @click="activate(chip, $event)">
        <oh-icon v-if="chip.icon" :icon="chip.icon" :width="iconSize" :height="iconSize" class="top-bar-chip-icon" />
        <span class="top-bar-chip-value">{{ chip.value }}</span>
        <span v-if="plan.words && chip.word" class="top-bar-chip-word">{{ chip.word }}</span>
      </button>
      <button
        v-if="plan.hidden"
        type="button"
        class="top-bar-chip top-bar-chip-more"
        :aria-label="$t('topbar.more', { n: plan.hidden }, plan.hidden)"
        :title="$t('topbar.more', { n: plan.hidden }, plan.hidden)"
        @click="openAll">
        <span class="top-bar-chip-value">+{{ plan.hidden }}</span>
      </button>
    </span>
  </div>
</template>

<style lang="stylus">
.top-status-bar
  display flex
  align-items center
  min-width 0
  overflow hidden
  &.top-status-bar-inline
    flex 1 1 auto
  // placed in the top bar: absolutely, between the title and the buttons, by the script
  &:not(.top-status-bar-inline)
    position absolute
    top 50%
    transform translateY(-50%)
    z-index 1
  .top-bar-chips
    display inline-flex
    align-items center
    gap 6px
    white-space nowrap
    font-size 12px
    line-height 1
    font-variant-numeric tabular-nums
  .top-bar-chip
    display inline-flex
    align-items center
    gap 3px
    margin 0
    padding 4px 8px 4px 6px
    border 0
    border-radius 999px
    font inherit
    cursor pointer
    color var(--chip-color)
    background unquote('color-mix(in srgb, var(--chip-color) 14%, transparent)')
    --chip-color var(--f7-list-item-footer-text-color)
  .top-bar-chip-icon
    flex none
  .top-bar-chip-value
    font-weight 600
    color var(--f7-text-color)
  .top-bar-chip-word
    font-weight 500
    color var(--f7-text-color)
// a phone gets smaller chips so that more of them fit
.top-status-bar.top-status-bar-compact .top-bar-chips
  gap 4px
  font-size 11px
  .top-bar-chip
    padding 3px 6px 3px 5px
    gap 2px
// the title takes this row once the navbar is not large or has collapsed
.navbar:not(.navbar-large) .top-status-bar:not(.top-status-bar-inline), .navbar-large-collapsed .top-status-bar:not(.top-status-bar-inline)
  display none
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { normalizeActionList } from '@/assets/definitions/widgets/actions'
import { useStatesStore } from '@/js/stores/useStatesStore'
import { useWidgetAction, type WidgetActionConfig } from '@/components/widgets/useWidgetAction'
import { useWidgetExpression } from '@/components/widgets/useWidgetExpression'
import type { WidgetContext } from '@/components/widgets/types'

import { summarize, type HouseKind } from '@/js/topbar/house-status'
import { DEFAULT_AUDIENCE, inAudience, type TopBarChip, type TopBarDefinition } from '@/js/topbar/topbar-config'
import {
  barSheet,
  definition as storedDefinition,
  groupMembers,
  isDenied,
  loadDefinition,
  openHouseKind,
  register,
  release,
  semanticEntries,
  update
} from '@/js/topbar/topbar-live'
import { isCompact, planBar } from '@/js/topbar/topbar-plan'
import { namesOf, resolveChips, type ResolveEnv, type ResolvedChip } from '@/js/topbar/topbar-resolve'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUserStore } from '@/js/stores/useUserStore'
import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'

const props = defineProps<{
  /** Shows this bar instead of the stored one, as a preview that does not react to taps. */
  preview?: TopBarDefinition
  /** Draws the bar in the flow of the page instead of in the top bar. */
  inline?: boolean
}>()

const { t } = useI18n()
const states = useStatesStore()
const uiOptions = useUIOptionsStore()
const { evaluateExpression } = useWidgetExpression()

const root = ref<HTMLElement | null>(null)
const left = ref(0)
const width = ref(0)
const viewport = ref(window.innerWidth)
let observer: ResizeObserver | null = null

const UNDEFINED_STATE = { state: '-', type: '-' }
// what expressions and the toggle action see as `items`: the states the bar has, never a new subscription of the page
const itemsView = new Proxy(
  {},
  { get: (_target, name) => (typeof name === 'string' ? (states.itemStates.get(name) ?? UNDEFINED_STATE) : undefined) }
)
const context = (chip?: TopBarChip) =>
  ({
    component: { component: 'TopBarChip', config: chip ?? {} },
    config: chip ?? {},
    props: {},
    store: itemsView
  }) as unknown as WidgetContext
const { performAction } = useWidgetAction(
  toRef(() => context()),
  toRef(() => ({}) as WidgetActionConfig),
  evaluateExpression
)

const userStore = useUserStore()
const viewer = computed(() => ({ loggedIn: userStore.noAuth || !!userStore.user, admin: userStore.isAdmin() }))
const barDefinition = computed(() => props.preview ?? storedDefinition.value)
const enabled = computed(
  () => props.inline || (!uiOptions.hideTopBar && inAudience(barDefinition.value?.showTo ?? DEFAULT_AUDIENCE, viewer.value))
)
const chips = computed<TopBarChip[]>(() => barDefinition.value?.chips ?? [])
const needsModel = computed(() => chips.value.some((c) => c.kind === 'semantic'))

const summary = computed(() => {
  if (!needsModel.value) return null
  return summarize(semanticEntries.value, (name) => states.itemStates.get(name)?.state)
})

const env = computed<ResolveEnv>(() => ({
  state: (name) => states.itemStates.get(name),
  members: groupMembers,
  allowed: (audience) => inAudience(audience, viewer.value),
  denied: isDenied,
  semantic: summary.value,
  evaluate: (chip, expression) => {
    const text = expression.startsWith('=') ? expression : `=${expression}`
    return evaluateExpression(`${chip.id}:${text}`, text, context(chip))
  },
  text: (key, params, plural) => (plural === undefined ? t(key, params ?? {}) : t(key, params ?? {}, plural))
}))

const resolved = computed<ResolvedChip[]>(() => (enabled.value ? resolveChips(chips.value, env.value) : []))
const compact = computed(() => isCompact(viewport.value))
const iconSize = computed(() => (compact.value ? 12 : 14))
const plan = computed(() =>
  width.value > 0
    ? planBar(
        resolved.value.map((c) => ({ key: c.id, value: c.value, word: c.word, priority: c.priority })),
        width.value,
        compact.value
      )
    : { keys: new Set<string>(), words: false, hidden: 0 }
)
const shown = computed(() => resolved.value.filter((c) => plan.value.keys.has(c.id)))
const boxStyle = computed(() => (props.inline ? undefined : { left: left.value + 'px', maxWidth: width.value + 'px' }))

// only the Items the chips need are read from the server
const consumer = register()
const need = computed(() => {
  const names = new Set<string>()
  const semanticNames = (kind: HouseKind) => semanticEntries.value.filter((e) => e.kind === kind).flatMap((e) => e.names)
  const groups: string[] = []
  if (enabled.value) {
    for (const chip of chips.value) {
      if (chip.kind === 'group' && chip.group) groups.push(chip.group)
      for (const name of namesOf(chip, env.value, semanticNames)) names.add(name)
    }
  }
  return { names: [...names], semantic: enabled.value && needsModel.value, groups }
})
watch(
  need,
  (value, old) => {
    if (old && value.semantic === old.semantic && value.groups.join() === old.groups.join() && value.names.join() === old.names.join())
      return
    update(consumer, value)
  },
  { immediate: true }
)

function activate(chip: ResolvedChip, event: Event) {
  if (props.preview) return
  const config = chip.chip
  if (normalizeActionList(config.action as string | string[] | undefined).length) {
    performAction(event, '', context(config), config as WidgetActionConfig)
    return
  }
  if (config.kind === 'semantic' && config.preset) {
    const kind = config.preset
    openHouseKind(kind, summary.value?.active[kind] ?? [], summary.value?.entries[kind] ?? [], chip.label || t(`topbar.kind.${kind}.title`))
    return
  }
  if (config.kind === 'item' && config.item) {
    barSheet.mode = 'items'
    barSheet.kind = ''
    barSheet.title = chip.label || config.item
    barSheet.names = [config.item]
  } else if (config.kind === 'group' && config.group) {
    barSheet.mode = 'items'
    barSheet.kind = ''
    barSheet.title = chip.label || config.group
    barSheet.names = groupMembers(config.group) ?? []
  }
}

function openAll() {
  if (props.preview) return
  barSheet.overview = resolved.value.map((c) => ({
    id: c.id,
    icon: c.icon,
    color: c.color,
    title: c.label || c.value,
    value: c.value,
    open: () => {
      barSheet.mode = 'none'
      activate(c, new Event('click'))
    }
  }))
  barSheet.title = t('topbar.sheet.overview')
  barSheet.mode = 'overview'
}

function measure() {
  const el = root.value
  if (!el) return
  if (props.inline) {
    width.value = Math.floor(el.clientWidth)
    viewport.value = window.innerWidth
    return
  }
  const inner = el.closest('.navbar-inner') as HTMLElement | null
  const right = el.parentElement
  if (!inner || !right) return
  const box = right.getBoundingClientRect()
  let leftEdge = (inner.querySelector('.left') as HTMLElement | null)?.getBoundingClientRect().right ?? inner.getBoundingClientRect().left
  // any other strip in the top bar that is drawn before this one, such as a live power strip, keeps its place
  for (const other of Array.from(right.querySelectorAll('[data-top-bar-strip]'))) {
    if (other === el) continue
    const r = other.getBoundingClientRect()
    if (r.width > 0) leftEdge = Math.max(leftEdge, r.right)
  }
  const rightEdge = right.getBoundingClientRect().left
  left.value = Math.round(leftEdge - box.left + 8)
  width.value = Math.max(0, Math.floor(rightEdge - leftEdge - 16))
  viewport.value = window.innerWidth
}

// the endpoints of the server are known once the app has started
const runtime = useRuntimeStore()
watch(
  () => !!runtime.apiEndpoint('ui'),
  (known) => {
    if (known) void loadDefinition()
  },
  { immediate: true }
)

onMounted(() => {
  const el = root.value
  if (!el || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(measure)
  const parent = props.inline ? el.parentElement : (el.closest('.navbar-inner') as HTMLElement | null)
  if (parent) observer.observe(parent)
  if (props.inline) observer.observe(el)
  if (!props.inline) {
    const right = el.parentElement
    if (right) {
      observer.observe(right)
      right.querySelectorAll('[data-top-bar-strip]').forEach((other) => {
        if (other !== el) observer?.observe(other)
      })
    }
    const l = parent?.querySelector('.left')
    if (l) observer.observe(l)
  }
  measure()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  release(consumer)
})
</script>
