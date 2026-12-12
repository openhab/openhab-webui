<template>
  <div
    ref="tableContainer"
    class="table-container resizable-table-container no-swipe-panel"
    :class="{ 'resize-hovering': columnResizeEnabled && (hoveredResizeHandle >= 0 || activeResizeHandle >= 0) }"
    @mousemove="handleTableMouseMove"
    @mouseleave="handleTableMouseLeave"
    @mousedown="handleTableMouseDown"
    @dblclick="handleTableDoubleClick"
    @touchstart="handleTableTouchStart">
    <div ref="scrollContainer" @scroll="handleContainerScroll" class="container" tabindex="0">
      <div
        v-if="columnResizeEnabled"
        class="resizable-table-header-overlay"
        :class="{ 'resizable-table-header-overlay-visible': showColumnHeaders }"
        :style="{ width: totalTableWidth + 'px' }">
        <div
          v-for="(col, i) in columns"
          :key="i"
          class="resizable-table-header-cell"
          :class="{ 'resizable-table-header-cell-sticky': i === 0 }"
          :style="{ width: columnWidths[i] + 'px' }">
          <span>{{ col.label }}</span>
        </div>
      </div>
      <table
        ref="table"
        class="resizable-table"
        :style="columnResizeEnabled ? { tableLayout: 'fixed', width: totalTableWidth + 'px' } : { width: '100%' }"
        @click.prevent.stop="onTableClick">
        <colgroup v-if="columnResizeEnabled">
          <col v-for="(width, i) in columnWidths" :key="i" :style="{ width: width + 'px' }" />
        </colgroup>
        <tbody>
          <tr v-if="paddingTop > 0" aria-hidden="true">
            <td :colspan="columns.length" :style="{ height: `${paddingTop}px`, padding: 0, border: 0 }" />
          </tr>
          <tr
            v-for="virtualRow in virtualItems"
            :key="getItemKey(list[virtualRow.index])"
            :data-index="virtualRow.index"
            :ref="measureRowElement">
            <slot name="row" :item="list[virtualRow.index]" :index="virtualRow.index" />
          </tr>
          <tr v-if="paddingBottom > 0" aria-hidden="true">
            <td :colspan="columns.length" :style="{ height: `${paddingBottom}px`, padding: 0, border: 0 }" />
          </tr>
        </tbody>
      </table>
    </div>
    <div
      v-if="columnResizeEnabled && resizeGuideLeft !== null"
      class="resizable-table-guide"
      :class="{ 'resizable-table-guide-active': activeResizeHandle >= 0 }"
      :style="{ left: resizeGuideLeft + 'px', top: 0 + 'px', height: '100%' }"
      aria-hidden="true" />
  </div>
</template>

<style lang="stylus">
.resizable-table-container
  display block
  position relative
  .container
    overflow auto
    height 100%

.resizable-table-container.resize-hovering
  cursor col-resize

.resizable-table
  position relative
  border-collapse collapse
  table-layout auto

.resizable-table-header-overlay
  position sticky
  top 0
  z-index 4
  display flex
  align-items stretch
  height 31px
  margin-bottom -31px
  opacity 0
  transform translateY(-100%)
  transition opacity 0.12s ease, transform 0.12s ease
  pointer-events none

.resizable-table-header-overlay-visible
  opacity 1
  transform translateY(0)

.resizable-table-header-cell
  background var(--f7-bars-bg-color)
  color var(--f7-bars-text-color)
  box-sizing border-box
  padding 5px
  padding-right 14px
  text-align left
  font-weight bold
  box-shadow 0 1px 0 rgba(128, 128, 128, 0.3)
  user-select none
  white-space nowrap
  overflow hidden
  flex 0 0 auto

.resizable-table-header-cell-sticky
  position sticky
  left 0
  z-index 1

.resizable-table-guide
  position absolute
  width 2px
  transform translateX(-1px)
  background rgba(90, 90, 90, 0.95)
  box-shadow 0 0 0 1px rgba(255, 255, 255, 0.55)
  border-radius 1px
  opacity 0.9
  z-index 6
  pointer-events none
  transition opacity 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease

.resizable-table-guide-active
  background var(--f7-theme-color)
  box-shadow 0 0 0 1px rgba(255, 255, 255, 0.7)
  opacity 1

body.col-resizing .resizable-table-container
  *
    user-select none
    cursor col-resize !important

@media (pointer coarse)
  .resizable-table-guide
    opacity 0.8
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch, nextTick, type ComponentPublicInstance } from 'vue'
import { useStorage, debounceFilter } from '@vueuse/core'
import { useVirtualizer } from '@tanstack/vue-virtual'

/**
 * Reusable table shell with persisted resizable columns and virtualized scrolling. This component does not know anything about the row model, and does not render rows itself.
 *
 * Usage expectations:
 * - The parent owns row rendering and renders the row slot
 * - The parent listens for `auto-size-column` when column width depends on row data. A helper function 'autoSizeColumns' is exposed to compute widths based on sample text and table layout.
 * - Width persistence is keyed by `storageKey`, so callers should pass a stable, feature-specific key.
 * - Parent is responsible for applying styles to the table and its cells, including borders, padding, and text wrapping.
 *
 * This component intentionally does not know anything about the row model. It only owns
 * column widths, hover/drag/touch resize behavior, the temporary header overlay, and the
 * DOM handles needed by parents that manage table body content themselves.
 *
 * if fixedLineHeight is true, the component will measure the row height once and use it for all rows, improving performance for large lists. If false, the component will measure each row individually.
 */
type TableColumnDef = {
  label: string
  width?: string
  maxWidth?: string
}

/**
 * Public configuration surface for the table shell.
 *
 * `columnResizeEnabled` controls whether the component uses explicit column widths and
 * shows the resize affordance.
 */
const props = withDefaults(
  defineProps<{
    columns: TableColumnDef[]
    columnResizeEnabled: boolean
    storageKey: string
    defaultColumnWidths: number[]
    minColumnWidth?: number
    list: unknown[]
    getItemKey: (item: unknown) => string | number
    fixedLineHeight?: boolean
  }>(),
  {
    minColumnWidth: 40,
    fixedLineHeight: true
  }
)

/**
 * `scroll` lets the parent react to viewport changes.
 * `auto-size-column` lets the parent compute width from its own data model.
 */
const emit = defineEmits<{
  scroll: [event: Event]
  'scroll-to-bottom': [container: HTMLElement]
  'auto-size-column': [colIndex: number]
  tableClick: [event: MouseEvent]
}>()

const resizeHoverDistance = 6
let hasMeasured = false
let measuredLineHeight = 20
const tableRef = useTemplateRef('table')
const tableContainerRef = useTemplateRef('tableContainer')
const scrollContainerRef = useTemplateRef('scrollContainer')
const scrollLeft = ref(0)

const rowVirtualizer = useVirtualizer(
  computed(() => ({
    count: props.list.length,
    getScrollElement: () => scrollContainerRef.value,
    estimateSize: (index: number) => measuredLineHeight,
    getItemKey: (index: number) => props.getItemKey(props.list[index]),
    overscan: 5
  }))
)

const virtualItems = computed(() => rowVirtualizer.value.getVirtualItems())
const totalSize = computed(() => rowVirtualizer.value.getTotalSize())

const paddingTop = computed(() => (virtualItems.value.length > 0 ? virtualItems.value[0].start : 0))

const paddingBottom = computed(() =>
  virtualItems.value.length > 0 ? totalSize.value - virtualItems.value[virtualItems.value.length - 1].end : 0
)

const columnWidths = useStorage<number[]>(props.storageKey, [...props.defaultColumnWidths], localStorage, {
  flush: 'sync',
  writeDefaults: false,
  serializer: {
    read: (raw) => {
      try {
        const parsed = JSON.parse(raw)
        return isValidColumnWidths(parsed) ? parsed : [...props.defaultColumnWidths]
      } catch {
        return [...props.defaultColumnWidths]
      }
    },
    write: (value) => JSON.stringify(value)
  },
  eventFilter: debounceFilter(500)
})

// --- Column resize state & handlers ---
let resizingIndex = -1
let resizeStartX = 0
let resizeStartWidth = 0
const activeResizeHandle = ref(-1)
const hoveredResizeHandle = ref(-1)
const isHoveringTableTop = ref(false)

function syncScrollLeft() {
  scrollLeft.value = scrollContainerRef.value?.scrollLeft ?? 0
}

function handleContainerScroll(event: Event) {
  syncScrollLeft()
  emit('scroll', event)
}

function beginResize(clientX: number, colIndex: number) {
  resizingIndex = colIndex
  resizeStartX = clientX
  resizeStartWidth = columnWidths.value[colIndex]
  activeResizeHandle.value = colIndex
}

function startResize(event: MouseEvent, colIndex: number) {
  beginResize(event.clientX, colIndex)
  document.body.classList.add('col-resizing')
  document.body.style.cursor = 'col-resize'
  document.addEventListener('mousemove', handleResize)
  document.addEventListener('mouseup', stopResize)
}

function handleResize(event: MouseEvent) {
  if (resizingIndex < 0 || !props.columnResizeEnabled) return
  columnWidths.value[resizingIndex] = Math.max(props.minColumnWidth, resizeStartWidth + (event.clientX - resizeStartX))
  syncScrollLeft()
  rowVirtualizer.value.measure()
}

function stopResize() {
  if (resizingIndex < 0) return
  resizingIndex = -1
  activeResizeHandle.value = -1
  document.body.classList.remove('col-resizing')
  document.body.style.cursor = ''
  document.removeEventListener('mousemove', handleResize)
  document.removeEventListener('mouseup', stopResize)
}

function startResizeTouch(event: TouchEvent, colIndex: number) {
  if (event.touches.length !== 1) return
  const touch = event.touches[0]
  beginResize(touch.clientX, colIndex)
  document.addEventListener('touchmove', handleResizeTouch, { passive: false })
  document.addEventListener('touchend', stopResizeTouch)
  document.addEventListener('touchcancel', stopResizeTouch)
}

function handleResizeTouch(event: TouchEvent) {
  if (resizingIndex < 0 || event.touches.length !== 1) return
  event.preventDefault()
  const touch = event.touches[0]
  if (!props.columnResizeEnabled) return
  columnWidths.value[resizingIndex] = Math.max(props.minColumnWidth, resizeStartWidth + (touch.clientX - resizeStartX))
  syncScrollLeft()
  rowVirtualizer.value.measure()
}

function stopResizeTouch() {
  if (resizingIndex < 0) return
  resizingIndex = -1
  activeResizeHandle.value = -1
  document.removeEventListener('touchmove', handleResizeTouch)
  document.removeEventListener('touchend', stopResizeTouch)
  document.removeEventListener('touchcancel', stopResizeTouch)
}

function clearResizeHoverState() {
  if (resizingIndex >= 0) {
    stopResize()
    stopResizeTouch()
  }
  hoveredResizeHandle.value = -1
  activeResizeHandle.value = -1
  isHoveringTableTop.value = false
}

function updateTableHoverState(clientX: number, clientY: number) {
  if (!props.columnResizeEnabled) {
    clearResizeHoverState()
    return
  }

  const tableContainer = tableContainerRef.value
  if (!tableContainer) return

  const rect = tableContainer.getBoundingClientRect()
  const withinContainer = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom

  if (!withinContainer) {
    if (resizingIndex < 0) {
      hoveredResizeHandle.value = -1
    }
    isHoveringTableTop.value = false
    return
  }

  isHoveringTableTop.value = clientY - rect.top <= measuredLineHeight

  if (resizingIndex >= 0) return

  const localX = clientX - rect.left
  const scrolledX = localX + scrollLeft.value
  const stickyWidth = columnWidths.value[0] ?? 0

  let closestCol = -1
  let closestDist = Infinity

  for (let i = 0; i < columnBorders.value.length; i++) {
    const border = columnBorders.value[i]

    // Column 0 is sticky at left: 0, so its right border is always at columnWidths[0]
    if (i === 0) {
      const dist = Math.abs(localX - border.left)
      if (dist < closestDist) {
        closestDist = dist
        closestCol = 0
      }
      continue
    }

    // Skip other column borders that are currently scrolled underneath sticky column 0
    if (border.left - scrollLeft.value < stickyWidth) continue

    const dist = Math.abs(scrolledX - border.left)
    if (dist < closestDist) {
      closestDist = dist
      closestCol = i
    }
  }

  hoveredResizeHandle.value = closestDist <= resizeHoverDistance ? closestCol : -1
}

function handleTableMouseMove(event: MouseEvent) {
  updateTableHoverState(event.clientX, event.clientY)
}

function handleTableMouseLeave() {
  if (!props.columnResizeEnabled) return
  if (resizingIndex >= 0) return
  hoveredResizeHandle.value = -1
  isHoveringTableTop.value = false
}

function handleTableMouseDown(event: MouseEvent) {
  if (!props.columnResizeEnabled) return
  if (event.button !== 0 || hoveredResizeHandle.value < 0) return
  event.preventDefault()
  event.stopPropagation()
  startResize(event, hoveredResizeHandle.value)
}

function handleTableDoubleClick(event: MouseEvent) {
  if (!props.columnResizeEnabled) return
  if (hoveredResizeHandle.value < 0) return
  event.preventDefault()
  event.stopPropagation()
  emit('auto-size-column', hoveredResizeHandle.value)
}

function handleTableTouchStart(event: TouchEvent) {
  if (!props.columnResizeEnabled) return
  if (event.touches.length !== 1) return
  const touch = event.touches[0]
  updateTableHoverState(touch.clientX, touch.clientY)
  if (hoveredResizeHandle.value < 0) return
  startResizeTouch(event, hoveredResizeHandle.value)
}

/**
 * Imperative helpers exposed for parents that manage tbody content themselves.
 *
 * This keeps the resizable shell reusable while still supporting existing code paths that
 * append/remove rows manually or need direct access to the scroll container and table node.
 */
function resetColumnWidths() {
  if (!props.columnResizeEnabled) return
  columnWidths.value = [...props.defaultColumnWidths]
  localStorage.removeItem(props.storageKey)
}

function setColumnWidth(colIndex: number, width: number) {
  if (!props.columnResizeEnabled) return
  if (colIndex < 0 || colIndex >= columnWidths.value.length) return
  columnWidths.value[colIndex] = Math.max(props.minColumnWidth, width)
}

function getColumnWidth(colIndex: number): number {
  if (!props.columnResizeEnabled) return 0
  if (colIndex < 0 || colIndex >= columnWidths.value.length) return 0
  return columnWidths.value[colIndex]
}

function getTableBody(): HTMLTableSectionElement | null {
  return tableRef.value?.tBodies?.[0] ?? null
}

function getTableElement(): HTMLTableElement | null {
  return tableRef.value ?? null
}

function getContainerElement(): HTMLDivElement | null {
  return tableContainerRef.value ?? null
}

function getScrollContainerElement(): HTMLDivElement | null {
  return scrollContainerRef.value ?? null
}

function measureRowElement(el: Element | ComponentPublicInstance | null) {
  if (!el || !(el instanceof Element)) return
  if (props.fixedLineHeight && hasMeasured) return // Skip measuring if row height is fixed and already measured

  if (props.fixedLineHeight && !hasMeasured) {
    const newHeight = el.getBoundingClientRect().height
    const heightChanged = measuredLineHeight !== newHeight
    measuredLineHeight = newHeight
    hasMeasured = true
    // If the measured height differs from what was used for estimates, rebuild the index
    if (heightChanged) {
      rowVirtualizer.value.measure()
    }
  } else {
    rowVirtualizer.value.measureElement(el)
  }
}

function measure() {
  hasMeasured = false
  rowVirtualizer.value.measure()
}

function scrollTo(index: number) {
  rowVirtualizer.value.scrollToIndex(index, { align: 'start' })
}

function scrollToBottom(shouldScroll: () => boolean) {
  nextTick(() => {
    const container = scrollContainerRef.value
    if (!container || !shouldScroll() || props.list.length === 0) return

    rowVirtualizer.value.scrollToIndex(props.list.length - 1, { align: 'end' })

    // Re-sync after TanStack finishes measuring newly rendered bottom rows
    requestAnimationFrame(() => {
      if (!shouldScroll()) return
      container.scrollTop = container.scrollHeight
      emit('scroll-to-bottom', container)
    })
  })
}

const totalTableWidth = computed(() => columnWidths.value.reduce((sum, width) => sum + width, 0))

const columnBorders = computed(() => {
  let offset = 0
  return columnWidths.value.map((width, index) => {
    offset += width
    return {
      index,
      left: offset
    }
  })
})

const resizeGuideLeft = computed(() => {
  const guideIndex = activeResizeHandle.value >= 0 ? activeResizeHandle.value : hoveredResizeHandle.value
  if (guideIndex < 0) return null

  const borderLeft = columnBorders.value[guideIndex]?.left
  if (borderLeft === undefined) return null

  // Sticky column 0 never scrolls horizontally
  if (guideIndex === 0) return borderLeft

  const visualLeft = borderLeft - scrollLeft.value
  const stickyWidth = columnWidths.value[0] ?? 0
  return visualLeft >= stickyWidth ? visualLeft : null
})

const showColumnHeaders = computed(() => isHoveringTableTop.value || hoveredResizeHandle.value >= 0 || activeResizeHandle.value >= 0)

watch(
  () => props.columnResizeEnabled,
  (columnResizeEnabled) => {
    if (!columnResizeEnabled) {
      clearResizeHoverState()
    }
  }
)

watch(
  () => props.fixedLineHeight,
  (value: boolean) => {
    measure()
  }
)

function onTableClick(event: MouseEvent) {
  if (showColumnHeaders.value) {
    event.stopPropagation()
    event.preventDefault()
    return
  }

  const selection = window.getSelection()?.toString().trim() ?? ''
  if (selection.length > 0) {
    return
  }

  emit('tableClick', event)
}

// --- Lifecycle ---
onBeforeUnmount(() => {
  clearResizeHoverState()
})

// --- Methods ---
function isValidColumnWidths(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === props.defaultColumnWidths.length && value.every((n) => typeof n === 'number' && n > 0)
}

/**
 * Creates an offscreen clone of the table with auto layout, then measures the widths of each column based on the provided sample text.
 * @param sampleTexts Optional array of sample texts to set in the first row of the cloned table for width measurement.
 */
function autoSizeColumns(sampleTexts?: string[], widthMode: 'max-content' | '100%' = '100%'): number[] {
  const originalTable = tableRef.value ?? null
  if (!originalTable) return []

  const container = document.createElement('div')
  Object.assign(container.style, {
    position: 'absolute',
    visibility: 'hidden',
    top: '0',
    left: '0',
    width: '100%',
    overflow: 'auto',
    'scrollbar-gutter': widthMode === '100%' ? 'stable both-edges' : 'auto'
  })

  const clonedTable = originalTable.cloneNode(true) as HTMLTableElement
  clonedTable.style.tableLayout = 'auto'
  clonedTable.style.width = '100%'
  clonedTable.style.minWidth = '0'
  if (clonedTable.rows[0]?.getAttribute('aria-hidden') === 'true') {
    clonedTable.deleteRow(0) // delete the top padding row
  }

  const allCells = Array.from(clonedTable.querySelectorAll('th, td')) as HTMLElement[]
  allCells.forEach((cell) => {
    if ('width' in cell.style) {
      cell.style.removeProperty('width')
    }
  })

  const clonedRow = clonedTable.querySelector('tr')
  if (clonedRow && sampleTexts && sampleTexts.length > 0) {
    const cells = Array.from(clonedRow.children) as HTMLElement[]
    cells.forEach((cell, index) => {
      if (sampleTexts[index]) {
        cell.textContent = sampleTexts[index]
      }
      cell.style.width = props.columns[index]?.width ?? 'auto'
      if (props.columns[index]?.maxWidth) {
        cell.style.maxWidth = props.columns[index].maxWidth
      }
    })
  }

  const clonedColGroup = clonedTable.querySelector('colgroup')
  if (clonedColGroup) {
    clonedColGroup.remove()
  }

  container.appendChild(clonedTable)
  tableContainerRef.value?.appendChild(container)

  const autoColumnWidths: number[] = []
  if (clonedRow) {
    const cells = Array.from(clonedRow.children) as HTMLElement[]

    cells.forEach((cell, index) => {
      // Add a 2px fractional buffer to prevent layout text-wrapping glitches
      const idealWidth = Math.ceil(cell.getBoundingClientRect().width) + 2

      // Enforce systemic safety boundaries
      const finalWidth = Math.min(Math.max(idealWidth, props.minColumnWidth), 6000)
      autoColumnWidths[index] = finalWidth
    })
  }

  tableContainerRef.value?.removeChild(container)

  return autoColumnWidths
}

defineExpose({
  getTableBody,
  getTableElement,
  getContainerElement,
  getScrollContainerElement,
  resetColumnWidths,
  setColumnWidth,
  getColumnWidth,
  clearResizeHoverState,
  scrollTo,
  autoSizeColumns,
  scrollToBottom,
  scrollToOffset: (offset: number, options?: { align?: 'start' | 'center' | 'end' | 'auto'; behavior?: 'auto' | 'smooth' }) =>
    rowVirtualizer.value.scrollToOffset(offset, options),
  measure,
  rowVirtualizer
})
</script>
