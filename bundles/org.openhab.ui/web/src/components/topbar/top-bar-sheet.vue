<template>
  <f7-sheet
    class="top-bar-sheet"
    swipe-to-close
    backdrop
    close-by-backdrop-click
    :opened="barSheet.mode !== 'none'"
    @sheet:closed="onClosed">
    <div class="sheet-modal-swipe-step">
      <div class="top-bar-sheet-head">
        <span class="top-bar-sheet-title">{{ barSheet.title }}</span>
        <f7-link sheet-close :aria-label="$t('dialogs.close')" icon-f7="xmark_circle_fill" />
      </div>
    </div>
    <div class="top-bar-sheet-body">
      <f7-list v-if="barSheet.mode === 'overview'" dividers-ios strong-ios>
        <f7-list-item
          v-for="row in barSheet.overview"
          :key="row.id"
          link="#"
          :title="row.title"
          :after="row.value"
          @click.prevent="row.open()">
          <template #media>
            <oh-icon :icon="row.icon" :width="20" :height="20" :style="row.color ? { color: row.color } : undefined" />
          </template>
        </f7-list-item>
      </f7-list>
      <generic-widget-component v-else-if="fetched.length" :context="listContext" :key="barSheet.title + fetched.length" />
      <div v-else-if="loading" class="top-bar-sheet-empty">
        <f7-preloader />
      </div>
      <div v-else class="top-bar-sheet-empty">{{ $t('topbar.sheet.empty') }}</div>
    </div>
  </f7-sheet>
</template>

<style lang="stylus">
.top-bar-sheet.sheet-modal
  height auto
  max-height 75%
  @media (--media-SM-up)
    left unquote('max(0px, calc(50% - 320px))')
    width unquote('min(640px, 100%)')
  .top-bar-sheet-head
    display flex
    align-items center
    justify-content space-between
    padding 12px 16px 4px
    font-size 17px
    font-weight 600
  .top-bar-sheet-body
    overflow-y auto
    max-height calc(75vh - 60px)
    padding-bottom var(--f7-safe-area-bottom)
    .top-bar-sheet-empty
      padding 24px 16px
      text-align center
      color var(--f7-list-item-footer-text-color)
</style>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import * as api from '@/api'
import GenericWidgetComponent from '@/components/widgets/generic-widget-component.vue'
import itemDefaultListComponent from '@/components/widgets/standard/list/default-list-item'
import type { WidgetContext } from '@/components/widgets/types'
import { useStatesStore } from '@/js/stores/useStatesStore'
import { barSheet } from '@/js/topbar/topbar-live'

// --- Constants/Store/Types ---
const MAX_ITEMS = 60

// --- State/Data ---
const fetched = ref<api.EnrichedItem[]>([])
const loading = ref(false)
// only the answers to the latest request are shown
let request = 0

// --- Computed ---
const listContext = computed<WidgetContext>(() => {
  const slots = fetched.value.map((item) => {
    const component = itemDefaultListComponent(item)
    component.config.title = item.label || item.name
    return component
  })
  return {
    store: useStatesStore().trackedItems,
    component: { component: 'oh-list', config: { mediaList: true }, slots: { default: slots } }
  } as unknown as WidgetContext
})

// --- Watchers ---
watch(
  () => [barSheet.mode, barSheet.names.join(',')],
  async () => {
    const current = ++request
    fetched.value = []
    if (barSheet.mode !== 'items' || !barSheet.names.length) {
      loading.value = false
      return
    }
    loading.value = true
    const names = barSheet.names.slice(0, MAX_ITEMS)
    const items = await Promise.all(names.map((itemName) => api.getItemByName({ itemName, metadata: 'semantics' }).catch(() => undefined)))
    if (current !== request) return
    fetched.value = items.filter((i): i is api.EnrichedItem => !!i)
    loading.value = false
  }
)

// --- Methods ---
function onClosed() {
  barSheet.mode = 'none'
  // the rows hold the bar that opened them
  barSheet.overview = []
}
</script>
