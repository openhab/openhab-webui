<template>
  <f7-sheet
    class="top-bar-sheet"
    swipe-to-close
    backdrop
    close-by-backdrop-click
    :opened="barSheet.mode !== 'none'"
    @sheet:closed="barSheet.mode = 'none'">
    <div class="sheet-modal-swipe-step">
      <div class="top-bar-sheet-head">
        <span class="top-bar-sheet-title">{{ barSheet.title }}</span>
        <f7-link sheet-close :aria-label="$t('topbar.sheet.close')" icon-f7="xmark_circle_fill" />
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
      <template v-else>
        <f7-segmented v-if="showToggle" strong class="top-bar-sheet-toggle">
          <f7-button :active="!all" :text="$t('topbar.sheet.active')" @click="all = false" />
          <f7-button :active="all" :text="$t('topbar.sheet.all')" @click="all = true" />
        </f7-segmented>
        <generic-widget-component v-if="rows.length" :context="listContext" :key="barSheet.title + String(all) + rows.length" />
        <div v-else class="top-bar-sheet-empty">{{ $t('topbar.sheet.empty') }}</div>
      </template>
    </div>
  </f7-sheet>
</template>

<style lang="stylus">
.top-bar-sheet.sheet-modal
  height auto
  max-height 75%
  @media (min-width 700px)
    left calc(50% - 320px)
    width 640px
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
    .top-bar-sheet-toggle
      margin 8px 16px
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
import { summarize } from '@/js/topbar/house-status'
import { barSheet, semanticEntries } from '@/js/topbar/topbar-live'

const MAX_ITEMS = 60

const all = ref(false)
const fetched = ref<api.EnrichedItem[]>([])

const kind = computed(() => (barSheet.mode === 'items' ? barSheet.kind : ''))
const summary = computed(() =>
  kind.value ? summarize(semanticEntries.value, (name) => useStatesStore().itemStates.get(name)?.state) : null
)
const isAverage = computed(() => kind.value === 'temperature' || kind.value === 'humidity')
const showToggle = computed(
  () =>
    !!kind.value && !isAverage.value && (summary.value?.entries[kind.value]?.length ?? 0) > (summary.value?.active[kind.value]?.length ?? 0)
)

interface Row {
  node: unknown
  label: string
  room: string
}

const rows = computed<Row[]>(() => {
  if (barSheet.mode !== 'items') return []
  if (kind.value && summary.value) {
    const k = kind.value
    const list = isAverage.value || all.value ? summary.value.entries[k] : summary.value.active[k]
    return [...list]
      .sort((a, b) => a.room.localeCompare(b.room) || a.label.localeCompare(b.label))
      .map((e) => ({ node: e.node, label: e.label, room: e.room }))
  }
  return fetched.value.map((item) => ({ node: item, label: item.label || item.name, room: '' }))
})

const listContext = computed<WidgetContext>(() => {
  const slots = rows.value.map((row) => {
    const component = itemDefaultListComponent(row.node)
    component.config.title = row.label
    if (row.room) component.config.footer = row.room
    return component
  })
  return {
    store: useStatesStore().trackedItems,
    component: { component: 'oh-list', config: { mediaList: true }, slots: { default: slots } }
  } as unknown as WidgetContext
})

watch(
  () => [barSheet.mode, barSheet.names.join(',')],
  async () => {
    all.value = false
    if (barSheet.mode !== 'items' || barSheet.kind || !barSheet.names.length) {
      fetched.value = []
      return
    }
    const names = barSheet.names.slice(0, MAX_ITEMS)
    const items = await Promise.all(names.map((itemName) => api.getItemByName({ itemName, metadata: 'semantics' }).catch(() => undefined)))
    fetched.value = items.filter((i): i is api.EnrichedItem => !!i)
  }
)
</script>
