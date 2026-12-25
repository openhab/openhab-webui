<template>
  <div
    ref="root"
    class="top-status-bar"
    :class="{ 'top-status-bar-inline': inline, 'top-status-bar-compact': compact, 'top-status-bar-scrolling': scrolling }"
    :style="boxStyle">
    <button
      v-if="scrolling"
      ref="leftArrow"
      type="button"
      class="top-bar-arrow top-bar-arrow-left"
      :disabled="!canLeft"
      :aria-label="$t('topbar.scroll.left')"
      @click="page(-1)">
      <f7-icon f7="chevron_left" size="14" />
    </button>
    <span
      v-if="shown.length || plan.hidden"
      ref="scroller"
      class="top-bar-chips"
      :class="{ 'top-bar-chips-scroll': scrolling, 'top-bar-fade-left': scrolling && canLeft, 'top-bar-fade-right': scrolling && canRight }"
      role="group"
      :aria-label="$t('topbar.label')"
      @scroll.passive="updateArrows"
      @pointerdown="touch"
      @wheel.passive="touch">
      <button
        v-if="needAttention.length && scrolling"
        type="button"
        class="top-bar-badge"
        :class="{ 'top-bar-badge-alert': needAttention.some((c) => c.level === 'alert') }"
        :aria-label="attentionText"
        :title="attentionText"
        @click="openAll(true, $event)">
        {{ needAttention.length }}
      </button>
      <button
        v-for="chip in shown"
        :key="chip.id"
        type="button"
        class="top-bar-chip"
        :data-chip="chip.id"
        :class="chip.level === 'info' ? undefined : `top-bar-chip-${chip.level}`"
        :style="chip.color ? { '--chip-color': chip.color } : undefined"
        :aria-label="chip.aria"
        :title="chip.aria"
        @click="activate(chip, $event)">
        <oh-icon v-if="chip.icon" :icon="chip.icon" :width="iconSize" :height="iconSize" class="top-bar-chip-icon" />
        <span v-if="!iconOnly(chip)" class="top-bar-chip-value" :style="roomOf(chip)">{{ chip.value }}</span>
        <span v-if="plan.words && chip.word" class="top-bar-chip-word">{{ chip.word }}</span>
      </button>
      <button
        v-if="plan.hidden"
        type="button"
        class="top-bar-chip top-bar-chip-more"
        :aria-label="$t('topbar.more', { n: plan.hidden }, plan.hidden)"
        :title="$t('topbar.more', { n: plan.hidden }, plan.hidden)"
        @click="openAll(false, $event)">
        <span class="top-bar-chip-value">+{{ plan.hidden }}</span>
      </button>
      <button
        v-if="needAttention.length && !scrolling"
        type="button"
        class="top-bar-badge"
        :class="{ 'top-bar-badge-alert': needAttention.some((c) => c.level === 'alert') }"
        :aria-label="attentionText"
        :title="attentionText"
        @click="openAll(true, $event)">
        {{ needAttention.length }}
      </button>
    </span>
    <button
      v-if="scrolling"
      ref="rightArrow"
      type="button"
      class="top-bar-arrow top-bar-arrow-right"
      :disabled="!canRight"
      :aria-label="$t('topbar.scroll.right')"
      @click="page(1)">
      <f7-icon f7="chevron_right" size="14" />
    </button>
    <!-- the chips as they lay out, to know how many fit -->
    <span v-if="!scrolling && resolved.length" ref="probe" class="top-bar-chips top-bar-probe" aria-hidden="true">
      <span v-for="chip in resolved" :key="chip.id" :data-key="chip.id" class="top-bar-chip">
        <oh-icon v-if="chip.icon" :icon="chip.icon" :width="iconSize" :height="iconSize" class="top-bar-chip-icon" />
        <span v-if="!iconOnly(chip)" class="top-bar-chip-value" :style="roomOf(chip)">{{ chip.value }}</span>
      </span>
    </span>
  </div>
</template>

<style lang="stylus">
.top-status-bar
  --top-bar-text var(--f7-text-color)
  --top-bar-muted var(--f7-list-item-footer-text-color)
  display flex
  align-items center
  min-width 0
  overflow hidden
  // room above and below the chips for the badge's hit area, which the overflow would cut
  padding 2px 0
  &.top-status-bar-inline
    flex 1 1 auto
    position relative
    margin -2px 0
  // placed in the top bar: absolutely, between the title and the buttons, by the script
  &:not(.top-status-bar-inline)
    position absolute
    top 50%
    transform translateY(-50%)
    z-index 1
  .top-bar-chips
    display inline-flex
    align-items center
    gap 5px
    white-space nowrap
    font-size 12px
    line-height 1
    font-variant-numeric tabular-nums
  .top-bar-chip
    position relative
    display inline-flex
    // a bare button is 100% wide in the stylesheet of the app
    width auto
    align-items center
    justify-content center
    gap 3px
    box-sizing border-box
    height 22px
    margin 0
    padding 0 8px 0 6px
    border 0
    border-radius 999px
    font inherit
    cursor pointer
    color var(--chip-color)
    background rgba(128, 128, 128, 0.14)
    --chip-color var(--top-bar-muted)
  // a chip that needs attention: a ring in its colour and a small dot that pulses, unless motion is reduced; the plain CSS
  // below fills the chip instead where the browser can
  .top-bar-chip-attention, .top-bar-chip-alert
    background rgba(128, 128, 128, 0.24)
    box-shadow inset 0 0 0 1px var(--chip-color)
    &::after
      content ''
      position absolute
      top 1px
      right 1px
      width 5px
      height 5px
      border-radius 50%
      background var(--chip-color)
      @media (prefers-reduced-motion: no-preference)
        animation top-bar-pulse 2s ease-in-out infinite
  .top-bar-badge
    flex none
    width auto
    min-width 16px
    height 16px
    margin 0
    padding 0 4px
    border 0
    border-radius 8px
    font inherit
    font-size 10px
    font-weight 700
    cursor pointer
    color #fff
    background var(--f7-color-orange)
    position relative
    // a hit area of at least 24 px each way that changes no layout
    &::before
      content ''
      position absolute
      inset -4px
    &.top-bar-badge-alert
      background var(--f7-color-red)
  .top-bar-probe
    position absolute
    left 0
    top 0
    visibility hidden
    pointer-events none
  // a phone swipes the chips sideways; arrows show on the side that has more, where the chips fade out
  .top-bar-chips-scroll
    --fade-left 0px
    --fade-right 0px
    -webkit-mask-image unquote('linear-gradient(to right, transparent, #000 var(--fade-left), #000 calc(100% - var(--fade-right)), transparent)')
    mask-image unquote('linear-gradient(to right, transparent, #000 var(--fade-left), #000 calc(100% - var(--fade-right)), transparent)')
    min-width 0
    padding 2px 0
    margin -2px 0
    overflow-x auto
    overflow-y hidden
    scroll-snap-type x proximity
    overscroll-behavior-x contain
    overflow-anchor none
    -webkit-overflow-scrolling touch
    touch-action pan-x
    scrollbar-width none
    &::-webkit-scrollbar
      display none
    .top-bar-chip
      flex none
      scroll-snap-align start
    &.top-bar-fade-left
      --fade-left 28px
    &.top-bar-fade-right
      --fade-right 28px
  .top-bar-arrow
    position absolute
    top 0
    bottom 0
    z-index 2
    width 28px
    margin 0
    padding 0
    border 0
    display flex
    align-items center
    cursor pointer
    color var(--top-bar-text)
    background transparent
    &[disabled]
      visibility hidden
    &.top-bar-arrow-left
      justify-content flex-start
      left 0
    &.top-bar-arrow-right
      justify-content flex-end
      right 0
  .top-bar-chip-icon
    flex none
  .top-bar-chip-value
    font-weight 600
    color var(--top-bar-text)
    text-align center
    // room above and below the letters: a long value is cut with an ellipsis, and what is cut must not be a descender
    line-height 1.4
    max-width 18ch
    overflow hidden
    text-overflow ellipsis
  .top-bar-chip-word
    font-weight 500
    color var(--top-bar-text)
// filled bars: the bars' text color only where the navbar's background is drawn behind the chips. A transparent navbar
// (Home's large one until it collapses, or one that shows once the page scrolls) lets the page show through.
.theme-filled .navbar:not(.navbar-transparent):not(.navbar-large-transparent) .top-status-bar,
.theme-filled .navbar.navbar-transparent-visible .top-status-bar,
.theme-filled .navbar.navbar-large-collapsed .top-status-bar
  --top-bar-text var(--f7-bars-text-color)
  --top-bar-muted var(--f7-bars-text-color)
@keyframes top-bar-pulse
  50%
    opacity 0.25
// a phone gets smaller chips so that more of them fit
.top-status-bar.top-status-bar-compact .top-bar-chips
  gap 4px
  font-size 11px
  .top-bar-chip
    height 20px
    padding 0 6px 0 5px
    gap 2px
</style>

<!-- plain CSS: the colour functions below are not for the Stylus parser -->
<style>
@supports (background: color-mix(in srgb, red 14%, transparent)) {
  .top-status-bar .top-bar-chip {
    background: color-mix(in srgb, var(--chip-color) 14%, transparent);
  }
  .top-status-bar .top-bar-chip-attention,
  .top-status-bar .top-bar-chip-alert {
    background: color-mix(in srgb, var(--chip-color) 24%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--chip-color) 60%, transparent);
  }
}
/* A chip that needs attention is filled with its colour, and its text is black or white, whichever reads on that colour. */
@supports (color: oklch(from red clamp(0, (0.68 - l) * 1000, 1) 0 0)) {
  .top-status-bar .top-bar-chip-attention,
  .top-status-bar .top-bar-chip-alert {
    --chip-text: oklch(from var(--chip-color) clamp(0, (0.68 - l) * 1000, 1) 0 0);
    background: var(--chip-color);
    box-shadow: none;
    color: var(--chip-text);
  }
  .top-status-bar .top-bar-chip-attention .top-bar-chip-value,
  .top-status-bar .top-bar-chip-attention .top-bar-chip-word,
  .top-status-bar .top-bar-chip-alert .top-bar-chip-value,
  .top-status-bar .top-bar-chip-alert .top-bar-chip-word {
    color: var(--chip-text);
  }
  .top-status-bar .top-bar-chip-attention::after,
  .top-status-bar .top-bar-chip-alert::after {
    background: var(--chip-text);
  }
}
</style>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowReactive, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { normalizeActionList } from '@/assets/definitions/widgets/actions'
import { useStatesStore, type ItemState } from '@/js/stores/useStatesStore'
import { useWidgetAction, type WidgetActionConfig } from '@/components/widgets/useWidgetAction'
import { useWidgetExpression } from '@/components/widgets/useWidgetExpression'
import type { WidgetContext } from '@/components/widgets/types'
import { useBreakpoints } from '@/js/composables/useBreakpoints'

import { summarize, type HouseKind } from '@/js/topbar/house-status'
import {
  DEFAULT_AUDIENCE,
  DEFAULT_PHONE_OVERFLOW,
  DEFAULT_SHOW_ON,
  inAudience,
  type TopBarChip,
  type TopBarDefinition
} from '@/js/topbar/topbar-config'
import {
  barSheet,
  definition as storedDefinition,
  groupMembers,
  loadDefinition,
  openHouseKind,
  showItems,
  register,
  release,
  semanticEntries,
  update
} from '@/js/topbar/topbar-live'
import { orderChips } from '@/js/topbar/topbar-attention'
import { shortcutsToItems } from '@/js/topbar/topbar-eval'
import { createStateThrottle, layoutSignature, stableChips, stablePlan } from '@/js/topbar/topbar-quiet'
import { isCompact, isPhone, isPlaced, type BarPlan, isTextual, planBar, type MeasuredWidths } from '@/js/topbar/topbar-plan'
import { namesOf, resolveChips, type ResolveEnv, type ResolvedChip } from '@/js/topbar/topbar-resolve'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUserStore } from '@/js/stores/useUserStore'
import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'

// --- Constants/Store/Types ---
const UNDEFINED_STATE = { state: '-', type: '-' }
// a number keeps the widest room it has needed, so that the chips after it stay where they are when it loses a digit
const MAX_ROOM_CH = 8
// the badge takes a little of the room the chips are planned in
const BADGE_PX = 22

const states = useStatesStore()
const uiOptions = useUIOptionsStore()
const userStore = useUserStore()
const runtime = useRuntimeStore()

// --- Defines ---
const props = withDefaults(
  defineProps<{
    /** Shows this bar instead of the stored one, as a preview that does not react to taps. */
    preview?: TopBarDefinition
    /** Draws the bar in the flow of the page instead of in the top bar. */
    inline?: boolean
    /** Lays the preview out as a phone does, whatever the window. */
    phone?: boolean
    /** The bar of the Home page. */
    home?: boolean
  }>(),
  { preview: undefined, phone: undefined }
)

// --- Composables ---
const { t } = useI18n()
const { evaluateExpression } = useWidgetExpression()
const { width: viewport } = useBreakpoints()
const { performAction } = useWidgetAction(
  toRef(() => context()),
  toRef(() => ({}) as WidgetActionConfig),
  evaluateExpression
)

// --- State/Data ---
const root = ref<HTMLElement | null>(null)
const left = ref(0)
const width = ref(0)
const scroller = ref<HTMLElement | null>(null)
const probe = ref<HTMLElement | null>(null)
const leftArrow = ref<HTMLButtonElement | null>(null)
const rightArrow = ref<HTMLButtonElement | null>(null)
const canLeft = ref(false)
const canRight = ref(false)
const widths = ref<MeasuredWidths>({})
// the row starts at its first chip until someone moves it
let touched = false
/** Whether the navbar around the bar is a large one that has not collapsed; null until it has been measured. */
const largeNavbar = ref<boolean | null>(null)
let observer: ResizeObserver | null = null
let classObserver: MutationObserver | null = null

// what the chips show: the state of each Item as of its last visual update, at most one a second. Modbus Items report several
// times a second, and a bar that redraws and re-measures that often flickers; the page's own store keeps the latest state.
const shownStates = shallowReactive(new Map<string, ItemState>())
const throttle = createStateThrottle<ItemState>((name, state) => shownStates.set(name, state), { paused: () => document.hidden })
// what expressions see as `items`: the states the chips show; the toggle action reads the latest
const itemsView = viewOf((name) => shownStates.get(name))
const freshView = viewOf((name) => states.itemStates.get(name))

const room = reactive(new Map<string, number>())

// only the Items the chips need are read from the server
const consumer = register()
// the states of the Items the chips need go through the throttle; only a state that is not the last one given is passed on
const given = new Map<string, ItemState>()

let frame = 0

// --- Computed ---
const viewer = computed(() => ({ loggedIn: userStore.noAuth || !!userStore.user, admin: userStore.isAdmin() }))
const barDefinition = computed(() => props.preview ?? storedDefinition.value)
const placed = computed(() =>
  isPlaced({
    inline: props.inline,
    home: props.home,
    largeNavbar: largeNavbar.value,
    showOn: barDefinition.value?.showOn ?? DEFAULT_SHOW_ON,
    viewport: viewport.value
  })
)
const enabled = computed(
  () => props.inline || (placed.value && !uiOptions.hideTopBar && inAudience(barDefinition.value?.showTo ?? DEFAULT_AUDIENCE, viewer.value))
)
const chips = computed<TopBarChip[]>(() => barDefinition.value?.chips ?? [])
const needsModel = computed(() => chips.value.some((c) => c.kind === 'semantic'))

const summary = computed(() => {
  if (!needsModel.value) return null
  return summarize(semanticEntries.value, (name) => shownStates.get(name)?.state, runtime.measurementSystem === 'US' ? '°F' : '°C')
})

const env = computed<ResolveEnv>(() => ({
  state: (name) => shownStates.get(name),
  members: groupMembers,
  allowed: (audience) => inAudience(audience, viewer.value),
  semantic: summary.value,
  evaluate: (chip, expression) => {
    const text = shortcutsToItems(expression.startsWith('=') ? expression : `=${expression}`)
    return evaluateExpression(`${chip.id}:${text}`, text, context(chip))
  },
  text: (key, params, plural) => (plural === undefined ? t(key, params ?? {}) : t(key, params ?? {}, plural))
}))

// the same chips (and the same list) while nothing a chip shows has changed, so that a refresh redraws nothing
const resolved = computed<readonly ResolvedChip[]>((previous) =>
  stableChips(previous ?? [], enabled.value ? resolveChips(chips.value, env.value) : [])
)
const compact = computed(() => props.phone ?? isCompact(viewport.value))
const phoneLayout = computed(() => props.phone ?? isPhone(viewport.value))
// a phone swipes through the chips, in the order of their priority, unless the bar is set to fold them into "+N"
const scrolling = computed(() => phoneLayout.value && (barDefinition.value?.phoneOverflow ?? DEFAULT_PHONE_OVERFLOW) === 'scroll')
const iconSize = computed(() => (compact.value ? 12 : 14))
const items = computed(() => resolved.value.map((c) => ({ key: c.id, value: c.value, word: c.word, priority: c.priority, level: c.level })))
const needAttention = computed(() => resolved.value.filter((c) => c.level !== 'info'))
const attentionText = computed(() => t('topbar.attention', { n: needAttention.value.length }, needAttention.value.length))
const plan = computed<BarPlan>((previous) =>
  stablePlan(
    previous ?? null,
    width.value > 0 && !scrolling.value
      ? planBar(items.value, width.value - (needAttention.value.length ? BADGE_PX : 0), compact.value, widths.value)
      : { keys: new Set<string>(), words: false, hidden: 0 }
  )
)
// a row that scrolls starts with the chips that need attention; any other row keeps every chip where it is set up, so
// that a chip that starts to need attention moves none of the others
const shown = computed(() => (scrolling.value ? orderChips(resolved.value) : resolved.value.filter((c) => plan.value.keys.has(c.id))))
const boxStyle = computed(() =>
  props.inline ? undefined : { left: left.value + 'px', maxWidth: width.value + 'px', display: enabled.value ? undefined : 'none' }
)
// the chips are measured again when their layout changes, not when a value only changes its digits
const layout = computed(() => layoutSignature(resolved.value, iconOnly))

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

// --- Watchers ---
watch(
  resolved,
  (list) => {
    for (const chip of list) {
      if (isTextual(chip.value)) continue
      const ch = Math.min(MAX_ROOM_CH, chip.value.length)
      if (ch > (room.get(chip.id) ?? 0)) room.set(chip.id, ch)
    }
  },
  { immediate: true }
)
watch([layout, scrolling, compact, width], settle, { flush: 'post' })
watch(scroller, (el) => {
  if (el) observer?.observe(el)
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
watch(
  () => need.value.names.map((name) => [name, states.itemStates.get(name)] as const),
  (list) => {
    for (const [name, state] of list) {
      if (!state || given.get(name) === state) continue
      given.set(name, state)
      throttle.push(name, state)
    }
  },
  { immediate: true }
)
// the endpoints of the server are known once the app has started
watch(
  () => !!runtime.apiEndpoint('ui') && !uiOptions.hideTopBar,
  (wanted) => {
    if (wanted) loadDefinition().catch((e: unknown) => console.warn('Top bar: could not read the stored bar', e))
  },
  { immediate: true }
)

// --- Lifecycle hooks ---
onMounted(() => {
  document.addEventListener('visibilitychange', onVisible)
  const el = root.value
  if (!el || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(() => {
    measure()
    updateArrows()
  })
  const parent = props.inline ? el.parentElement : (el.closest('.navbar-inner') as HTMLElement | null)
  if (parent) observer.observe(parent)
  if (props.inline) observer.observe(el)
  if (!props.inline) {
    const right = el.parentElement
    if (right) observer.observe(right)
    const l = parent?.querySelector('.left')
    if (l) observer.observe(l)
  }
  if (!props.inline) {
    const navbar = el.closest('.navbar')
    if (navbar) {
      // a large navbar collapsing on scroll changes where the bar may go
      classObserver = new MutationObserver(measureSoon)
      classObserver.observe(navbar, { attributes: true, attributeFilter: ['class'] })
    }
    const title = (el.closest('.navbar-inner') as HTMLElement | null)?.querySelector('.title')
    if (title) {
      observer.observe(title)
      classObserver?.observe(title, { childList: true, characterData: true, subtree: true })
    }
  }
  if (scroller.value) observer.observe(scroller.value)
  measure()
  // other parts of the top bar settle after this one, and a phone turns
  measureSoon()
  window.addEventListener('resize', measureSoon)
  // icon fonts that arrive late change the width of every chip
  void document.fonts?.ready.then(settle)
  document.fonts?.addEventListener('loadingdone', settle)
  window.addEventListener('orientationchange', measureSoon)
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible)
  throttle.dispose()
  cancelAnimationFrame(frame)
  classObserver?.disconnect()
  window.removeEventListener('resize', measureSoon)
  document.fonts?.removeEventListener('loadingdone', settle)
  window.removeEventListener('orientationchange', measureSoon)
  observer?.disconnect()
  release(consumer)
})

// --- Methods ---
function viewOf(read: (name: string) => ItemState | undefined) {
  return new Proxy({}, { get: (_target, name) => (typeof name === 'string' ? (read(name) ?? UNDEFINED_STATE) : undefined) })
}

function context(chip?: TopBarChip, fresh = false) {
  return {
    component: { component: 'TopBarChip', config: chip ?? {} },
    config: chip ?? {},
    props: {},
    store: fresh ? freshView : itemsView
  } as unknown as WidgetContext
}

// a word such as "Online" is left to the icon on a phone; the sheet and the label keep it. A chip that needs attention says it.
function iconOnly(chip: ResolvedChip) {
  return !!chip.icon && (chip.value.trim() === '' || (compact.value && isTextual(chip.value) && chip.level === 'info'))
}

function roomOf(chip: ResolvedChip) {
  const ch = room.get(chip.id)
  return ch ? { minWidth: `${ch}ch` } : undefined
}

function touch() {
  touched = true
}

function updateArrows() {
  const el = scroller.value
  const hasLeft = !!el && el.scrollLeft > 2
  const hasRight = !!el && el.scrollLeft + el.clientWidth < el.scrollWidth - 2
  const focused = document.activeElement
  const losesFocus = (focused === leftArrow.value && !hasLeft) || (focused === rightArrow.value && !hasRight)
  canLeft.value = hasLeft
  canRight.value = hasRight
  // an arrow is disabled at the end of the row, and would take the keyboard focus with it
  if (losesFocus) void nextTick(() => (hasLeft ? leftArrow.value : hasRight ? rightArrow.value : null)?.focus())
}

function page(direction: -1 | 1) {
  const el = scroller.value
  if (!el) return
  touch()
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollBy({ left: direction * Math.max(60, el.clientWidth - 56), behavior: reduced ? 'auto' : 'smooth' })
}

function measureChips() {
  const el = probe.value
  if (!el) return
  const next: Record<string, number> = {}
  el.querySelectorAll<HTMLElement>('[data-key]').forEach((chip) => {
    const w = chip.getBoundingClientRect().width
    if (w > 0) next[chip.dataset.key as string] = Math.ceil(w)
  })
  if (JSON.stringify(next) !== JSON.stringify(widths.value)) widths.value = next
}

// what the chips need once the values or the window have changed, after the page has laid them out
function settle() {
  void nextTick(() => {
    measureChips()
    if (!touched && scroller.value && scroller.value.scrollLeft !== 0) scroller.value.scrollLeft = 0
    updateArrows()
  })
}

// a page that was in the background shows the latest states at once when it is back
function onVisible() {
  if (!document.hidden) throttle.flush()
}

function activate(chip: ResolvedChip, event: Event) {
  if (props.preview) return
  const config = chip.chip
  if (normalizeActionList(config.action as string | string[] | undefined).length) {
    performAction(event, '', context(config, true), config as WidgetActionConfig)
    return
  }
  if (config.kind === 'semantic' && config.preset) {
    const kind = config.preset
    openHouseKind(summary.value?.active[kind] ?? [], summary.value?.entries[kind] ?? [], chip.label || t(`topbar.kind.${kind}.title`))
    return
  }
  if (config.kind === 'item' && config.item) showItems(chip.label || config.item, [config.item])
  else if (config.kind === 'group' && config.group) showItems(chip.label || config.group, groupMembers(config.group) ?? [])
}

function openAll(onlyAttention: boolean, event: Event) {
  if (props.preview) return
  const opener = event.currentTarget as HTMLElement | null
  barSheet.overview = (onlyAttention ? needAttention.value : orderChips(resolved.value)).map((c) => ({
    id: c.id,
    icon: c.icon,
    color: c.color,
    title: c.label || c.value,
    value: c.value,
    open: () => {
      barSheet.mode = 'none'
      activate(c, clickOn(anchorFor(c.id, opener)))
    }
  }))
  barSheet.title = t(onlyAttention ? 'topbar.sheet.attention' : 'topbar.sheet.overview')
  barSheet.mode = 'overview'
}

// the sheet closes and lets go of its rows, so a popover is anchored to the bar
function anchorFor(id: string, opener: HTMLElement | null): HTMLElement | null {
  const chip = [...(scroller.value?.querySelectorAll<HTMLElement>('[data-chip]') ?? [])].find((el) => el.dataset.chip === id)
  return chip ?? (opener?.isConnected ? opener : root.value)
}

// a popover action is anchored to the target of the event
function clickOn(target: EventTarget | null | undefined): Event {
  const event = new Event('click')
  if (target) Object.defineProperty(event, 'target', { value: target })
  return event
}

function titleEnd(inner: HTMLElement): number {
  const title = inner.querySelector('.title') as HTMLElement | null
  if (!title) return 0
  const range = document.createRange()
  range.selectNodeContents(title)
  return range.getBoundingClientRect().right
}

function measure() {
  const el = root.value
  if (!el) return
  if (props.inline) {
    width.value = Math.floor(el.clientWidth)
    return
  }
  const inner = el.closest('.navbar-inner') as HTMLElement | null
  const right = el.parentElement
  if (!inner || !right) return
  const navbar = inner.closest('.navbar')
  largeNavbar.value = !!navbar?.classList.contains('navbar-large') && !navbar.classList.contains('navbar-large-collapsed')
  const box = right.getBoundingClientRect()
  let leftEdge = (inner.querySelector('.left') as HTMLElement | null)?.getBoundingClientRect().right ?? inner.getBoundingClientRect().left
  // the title is in the row of a regular navbar: the bar starts after it
  if (!largeNavbar.value) leftEdge = Math.max(leftEdge, titleEnd(inner))
  const rightEdge = right.getBoundingClientRect().left
  const before = 8
  left.value = Math.round(leftEdge - box.left + before)
  width.value = Math.max(0, Math.floor(rightEdge - leftEdge - before - 8))
}

function measureSoon() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(measure)
}
</script>
