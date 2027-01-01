<template>
  <span ref="root" class="top-status-bar" role="group" :aria-label="$t('topbar.label')" :style="box">
    <button
      v-for="chip in chips"
      :key="chip.id"
      type="button"
      class="top-bar-chip"
      :style="{ '--chip-color': `var(--f7-color-${chip.tone})` }"
      :disabled="!chip.card"
      :aria-label="chip.text"
      :title="chip.text"
      @click="chip.card && emit('open', chip.card)">
      <f7-icon :f7="chip.icon" size="14" />
      <span class="top-bar-chip-value">{{ chip.count }}</span>
    </button>
  </span>
</template>

<style lang="stylus">
// between the title and the buttons, placed by the script
.top-status-bar
  position absolute
  top 50%
  transform translateY(-50%)
  z-index 1
  display inline-flex
  gap 5px
  padding 2px 0
  overflow-x auto
  overflow-y hidden
  overscroll-behavior-x contain
  touch-action pan-x
  scrollbar-width none
  &::-webkit-scrollbar
    display none
  .top-bar-chip
    flex none
    display inline-flex
    align-items center
    gap 3px
    // a bare button is 100% wide in the stylesheet of the app
    width auto
    height 22px
    margin 0
    padding 0 8px 0 6px
    border 0
    border-radius 999px
    font inherit
    font-size 12px
    line-height 1
    color var(--chip-color)
    background rgba(128, 128, 128, 0.14)
    cursor pointer
    &[disabled]
      cursor default
  .top-bar-chip-value
    font-weight 600
    font-variant-numeric tabular-nums
    color var(--f7-text-color)
// a filled navbar is drawn behind the chips only while it is not transparent
.theme-filled .navbar:not(.navbar-transparent):not(.navbar-large-transparent) .top-status-bar,
.theme-filled .navbar.navbar-transparent-visible .top-status-bar,
.theme-filled .navbar.navbar-large-collapsed .top-status-bar
  .top-bar-chip, .top-bar-chip-value
    color var(--f7-bars-text-color)
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useBreakpoints } from '@/js/composables/useBreakpoints'
import { BREAKPOINTS } from '@/js/constants/breakpoints'
import { useModelStore } from '@/js/stores/useModelStore'
import { useStatesStore } from '@/js/stores/useStatesStore'
import { bestCard, buildEntries, HOUSE_KINDS, summarize, type HomeCard, type HouseKindInfo } from '@/js/topbar/house-status'

// --- Types ---
interface Chip extends HouseKindInfo {
  count: number
  text: string
  card: HomeCard | null
}

// --- Defines ---
const props = defineProps<{
  /** Whether the Home page shows a card to the user, so that a chip may open it. */
  cardShows: (card: HomeCard) => boolean
}>()
const emit = defineEmits<{ open: [card: HomeCard] }>()

// --- Composables ---
const { t } = useI18n()
const { width: viewport } = useBreakpoints()
const model = useModelStore()
const states = useStatesStore()

// --- State ---
const root = ref<HTMLElement | null>(null)
const left = ref(0)
const width = ref(0)
/** Whether the navbar is a large one that has not collapsed; null until it has been measured. */
const large = ref<boolean | null>(null)
/** Whether the page of the bar is the one that shows. The router keeps it mounted behind the next page. */
const current = ref(true)
let page: Element | null = null
let resizes: ResizeObserver | null = null
let changes: MutationObserver | null = null

// --- Computed ---
// a regular navbar has room beside its title only on a wide screen
const placed = computed(() => large.value === true || (large.value === false && viewport.value >= BREAKPOINTS.MD))
const box = computed(() => ({ left: `${left.value}px`, maxWidth: `${width.value}px`, display: placed.value ? undefined : 'none' }))

const entries = computed(() =>
  model.ready
    ? buildEntries({
        equipment: model.equipment.flatMap((card) => card.equipment),
        locations: model.locations.map((card) => card.item),
        properties: model.properties.flatMap((card) => card.points)
      })
    : []
)

const chips = computed<Chip[]>((previous) => {
  if (!placed.value) return []
  // reading a state puts the Item on the list of the page that shows
  if (!current.value) return previous ?? []
  const { active } = summarize(entries.value, (name) => states.trackedItems[name].state)
  return HOUSE_KINDS.filter(({ id }) => active[id].length).map((kind) => {
    const count = active[kind.id].length
    return {
      ...kind,
      count,
      text: `${t(`topbar.kind.${kind.id}.title`)}: ${count} ${t(`topbar.kind.${kind.id}.word`)}`,
      card: bestCard(active[kind.id], props.cardShows)
    }
  })
})

// --- Lifecycle hooks ---
onMounted(() => {
  page = root.value?.closest('.page') ?? null
  page?.addEventListener('page:beforeout', onPage)
  page?.addEventListener('page:afterin', onPage)
  const right = root.value?.parentElement
  const inner = root.value?.closest('.navbar-inner')
  const navbar = root.value?.closest('.navbar')
  if (!right || !inner || !navbar) return
  resizes = new ResizeObserver(measure)
  for (const el of [inner, right, inner.querySelector('.left'), inner.querySelector('.title')]) if (el) resizes.observe(el)
  // a large navbar collapses while the page scrolls
  changes = new MutationObserver(measure)
  changes.observe(navbar, { attributes: true, attributeFilter: ['class'] })
  const title = inner.querySelector('.title')
  if (title) changes.observe(title, { childList: true, characterData: true, subtree: true })
  measure()
})

onBeforeUnmount(() => {
  page?.removeEventListener('page:beforeout', onPage)
  page?.removeEventListener('page:afterin', onPage)
  resizes?.disconnect()
  changes?.disconnect()
})

// --- Methods ---
function onPage(event: Event) {
  current.value = event.type === 'page:afterin'
}

function measure() {
  const right = root.value?.parentElement
  const inner = root.value?.closest('.navbar-inner')
  const navbar = root.value?.closest('.navbar')
  if (!right || !inner || !navbar) return
  large.value = navbar.classList.contains('navbar-large') && !navbar.classList.contains('navbar-large-collapsed')
  const box = right.getBoundingClientRect()
  let start = inner.querySelector('.left')?.getBoundingClientRect().right ?? inner.getBoundingClientRect().left
  // in a large navbar the title is not in the row
  if (!large.value) start = Math.max(start, titleEnd(inner))
  left.value = Math.round(start - box.left + 8)
  width.value = Math.max(0, Math.floor(box.left - start - 16))
}

function titleEnd(inner: Element): number {
  const title = inner.querySelector('.title')
  if (!title) return 0
  const range = document.createRange()
  range.selectNodeContents(title)
  return range.getBoundingClientRect().right
}
</script>
