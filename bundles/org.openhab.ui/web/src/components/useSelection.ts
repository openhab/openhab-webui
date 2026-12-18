import { computed, ref, watch, type Ref } from 'vue'

/**
 * Manages multi-select state for list pages. Selected items are tracked and pruned when no longer in the list.
 * @param list IDs that can be selected (typically the filtered list)
 */
export function useSelection(list: Ref<string[]>) {
  // --- State ---
  const selected = ref(new Set<string>())
  const selectionMode = ref(false)
  const allSelected = computed(() => list.value.length > 0 && list.value.every((id) => selected.value.has(id)))
  const someSelected = computed(() => selected.value.size > 0 && !allSelected.value)

  watch(list, () => {
    const next = new Set<string>()
    for (const id of list.value) {
      if (isSelected(id)) {
        next.add(id)
      }
    }
    selected.value = next
  })
  // --- Methods ---

  function isSelected(id: string) {
    return selected.value.has(id)
  }

  function clearSelection() {
    selected.value.clear()
  }

  /** Enter or leave selection mode; leaving clears the selection. */
  function toggleSelectionMode() {
    selectionMode.value = !selectionMode.value
    if (!selectionMode.value) clearSelection()
  }

  function selectDeselectAll() {
    if (allSelected.value) {
      clearSelection()
    } else selected.value = new Set(list.value)
  }

  /** Toggle one ID, entering selection mode if needed. */
  function toggleItemSelection(id: string) {
    if (!list.value.includes(id)) return
    selectionMode.value = true
    if (!selected.value.delete(id)) selected.value.add(id)
  }

  function setItemSelection(id: string, checked: boolean) {
    if (checked) {
      if (!selected.value.has(id)) selected.value.add(id)
    } else {
      if (selected.value.has(id)) selected.value.delete(id)
    }
  }

  /** Ctrl/Meta-click: toggle, and leave selection mode when nothing is left selected. */
  function ctrlClick(event: MouseEvent, id: string) {
    event.preventDefault()
    toggleItemSelection(id)
    if (selected.value.size === 0) selectionMode.value = false
  }

  return {
    selected,
    selectionMode,

    allSelected,
    someSelected,
    isSelected,
    clearSelection,
    toggleSelectionMode,
    selectDeselectAll,
    toggleItemSelection,
    setItemSelection,
    ctrlClick
  }
}
