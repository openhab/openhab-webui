<template>
  <div
    class="split-button-container"
    :class="{ 'is-chip': chip, [`color-${color}`]: !!color }"
    :title="tooltip"
    :tooltip="tooltip"
    @keydown.esc="closeDropdown">
    <div
      class="split-button"
      :class="{
        'is-outlined': outlined,
        'is-filled': filled,
        'is-disabled': disabled,
        'is-large': large,
        'is-dialog': dialog
      }">
      <button type="button" class="button-label-btn" :disabled="disabled" :title="tooltip" :tooltip="tooltip" @click="emit('action')">
        {{ label }}
      </button>
      <button
        v-if="items.length"
        ref="dropdownTrigger"
        type="button"
        class="dropdown-trigger"
        :aria-label="dropdownAriaLabel"
        aria-haspopup="true"
        :aria-expanded="isDropdownOpen"
        :disabled="disabled"
        :title="tooltip"
        :tooltip="tooltip"
        @click.stop="toggleDropdown">
        <f7-icon ios="f7:chevron_down" md="material:arrow_drop_down" aurora="f7:chevron_down" size="14" />
      </button>
    </div>

    <Teleport to="body">
      <div v-if="isDropdownOpen" class="dropdown-backdrop split-button-dropdown-backdrop" @click="closeDropdown"></div>
      <div v-if="isDropdownOpen" ref="dropdownMenu" class="split-button-dropdown-menu" :style="dropdownStyle">
        <f7-list list-strong inset-ios class="no-margin no-hairlines">
          <f7-list-item
            v-for="item in items"
            :key="item.value"
            :title="item.title"
            :tooltip="item.tooltip"
            link
            no-chevron
            :disabled="item.disabled"
            :class="{ 'selected-item': selectedValue === item.value }"
            @click="selectItem(item)">
            <template #media>
              <span class="selection-dot" :style="{ opacity: selectedValue === item.value ? 1 : 0 }" />
            </template>
          </f7-list-item>
        </f7-list>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'

interface SplitButtonItem {
  value: string | number
  title: string
  disabled?: boolean
  tooltip?: string
}

withDefaults(
  defineProps<{
    label: string
    items: SplitButtonItem[]
    selectedValue?: string | number
    outlined?: boolean
    filled?: boolean
    chip?: boolean
    large?: boolean
    dialog?: boolean
    color?: string
    disabled?: boolean
    tooltip?: string
    dropdownAriaLabel?: string
  }>(),
  {
    outlined: false,
    filled: false,
    chip: false,
    large: false,
    dialog: false,
    disabled: false,
    tooltip: undefined,
    color: undefined,
    dropdownAriaLabel: 'Options'
  }
)

const emit = defineEmits<{
  action: []
  select: [value: string | number]
}>()

const isDropdownOpen = ref(false)
const dropdownTrigger = ref<HTMLButtonElement | null>(null)
const dropdownMenu = ref<HTMLDivElement | null>(null)
const dropdownStyle = ref<Record<string, string>>({})
async function toggleDropdown() {
  if (isDropdownOpen.value) {
    closeDropdown()
    return
  }
  isDropdownOpen.value = true
  await nextTick()
  dropdownStyle.value = {
    position: 'fixed',
    left: '8px',
    top: '8px',
    visibility: 'hidden',
    zIndex: '20000'
  }
  await nextTick()
  positionDropdown()
  requestAnimationFrame(positionDropdown)
}

function positionDropdown() {
  const triggerRect = dropdownTrigger.value?.getBoundingClientRect()
  if (!triggerRect) return
  const menuRect = dropdownMenu.value?.getBoundingClientRect()
  const menuWidth = menuRect?.width || 180
  const menuHeight = menuRect?.height || 180
  const margin = 8
  let left = triggerRect.right - menuWidth
  left = Math.max(margin, Math.min(left, window.innerWidth - menuWidth - margin))
  let top = triggerRect.bottom + 6
  if (top + menuHeight > window.innerHeight - margin) {
    top = triggerRect.top - menuHeight - 6
  }
  top = Math.max(margin, top)
  dropdownStyle.value = {
    position: 'fixed',
    left: `${left}px`,
    top: `${top}px`,
    visibility: 'visible',
    zIndex: '20000'
  }
}

onMounted(async () => {
  await nextTick()
  window.addEventListener('resize', positionDropdown)
  window.addEventListener('scroll', positionDropdown, true)
})

onUnmounted(() => {
  window.removeEventListener('resize', positionDropdown)
  window.removeEventListener('scroll', positionDropdown, true)
})

function closeDropdown(event?: Event) {
  if (!isDropdownOpen.value) return
  isDropdownOpen.value = false
  event?.stopPropagation()
  dropdownTrigger.value?.blur()
}

function selectItem(item: SplitButtonItem) {
  if (item.disabled) return
  emit('select', item.value)
  isDropdownOpen.value = false
}
</script>

<style scoped lang="stylus">
.split-button-container
  position relative
  display flex
  align-items center

.split-button
  display inline-flex
  align-items stretch
  box-sizing border-box
  height var(--f7-button-height, 44px)
  border-radius var(--f7-button-border-radius, 5px)
  border 1px solid var(--f7-button-border-color, var(--f7-theme-color, #2196f3))
  background-color var(--f7-button-bg-color, transparent)
  color var(--f7-theme-color, #2196f3)
  overflow hidden
  user-select none
  transition background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease

  &.is-large
    height var(--f7-button-large-height, 44px)

    .button-label-btn,
    .dropdown-trigger
      font-size var(--f7-button-large-font-size, var(--f7-button-font-size, 14px))
      font-weight var(--f7-button-large-font-weight, var(--f7-button-font-weight, 500))

  &.is-dialog
    height var(--f7-dialog-button-height, 44px)

    .button-label-btn,
    .dropdown-trigger
      font-size var(--f7-dialog-button-font-size, 14px)
      font-weight var(--f7-dialog-button-font-weight, 500)

  &.is-disabled
    opacity 0.65
    cursor default

    .button-label-btn,
    .dropdown-trigger
      cursor default
      pointer-events none

  &.is-outlined
    border-color var(--f7-theme-color-alt, #2196f3)

  &.is-filled
    background-color var(--f7-theme-color, #2196f3)
    color #ffffff

  .button-label-btn,
  .dropdown-trigger
    appearance none
    background transparent
    border none
    color inherit
    font-family inherit
    font-size var(--f7-button-font-size, 14px)
    font-weight var(--f7-button-font-weight, 500)
    line-height 1
    padding 0
    margin 0
    cursor pointer
    display inline-flex
    align-items center
    justify-content center
    transition background-color 0.15s ease

    &:hover
      background-color color-mix(unquote('in') srgb, currentColor 12%, transparent)

  .button-label-btn
    padding 0 12px

  .dropdown-trigger
    padding 0 8px
    border-left 1px solid color-mix(unquote('in') srgb, currentColor 35%, transparent)

.split-button-container.is-chip
  .split-button
    height 32px
    border-radius 16px
    border-color var(--f7-chip-border-color, rgba(255, 255, 255, 0.2))
    background-color var(--f7-chip-bg-color, rgba(0, 0, 0, 0.06))
    color var(--f7-text-color, inherit)

    &.is-outlined
      border-color var(--f7-theme-color-alt, #2196f3)

    &.is-filled
      background-color var(--f7-theme-color-alt, #2196f3)
      color #ffffff

    .button-label-btn,
    .dropdown-trigger
      font-size 13px

    .button-label-btn
      padding 0 8px 0 12px

.split-button-container
  .dropdown-backdrop
    position fixed
    top 0
    left 0
    width 100vw
    height 100vh
    z-index 400
    background transparent

  .split-button-dropdown-menu
    position absolute
    top calc(100% + 6px)
    right 0
    z-index 500
    min-width 180px
    background var(--f7-popover-bg-color, var(--f7-card-bg-color))
    box-shadow 0 4px 20px rgba(0, 0, 0, 0.15)
    border-radius var(--f7-card-border-radius, 10px)
    overflow hidden

    .list .item-title
      font-size 14px

    .selected-item
      color var(--f7-theme-color-alt, #2196f3)
      background-color color-mix(unquote('in') srgb, var(--f7-theme-color-alt, #2196f3) 8%, transparent)

    .item-media
      min-width 0 !important
      padding 0 !important
      margin-right 2px !important
      justify-content center

    .selection-dot
      width 6px
      height 6px
      border-radius 50%
      background-color var(--f7-theme-color-alt, #2196f3)
      transition opacity 0.15s ease
</style>

<style lang="stylus">
.split-button-dropdown-backdrop
  position fixed
  inset 0
  z-index 19990
  background transparent

.split-button-dropdown-menu
  min-width 180px
  max-width calc(100vw - 16px)
  background var(--f7-popover-bg-color, var(--f7-card-bg-color))
  box-shadow 0 4px 20px rgba(0, 0, 0, 0.15)
  border-radius var(--f7-card-border-radius, 10px)
  overflow hidden

  .list .item-title
    font-size 14px

  .selected-item
    color var(--f7-theme-color-alt, #2196f3)
    background-color color-mix(unquote('in') srgb, var(--f7-theme-color-alt, #2196f3) 8%, transparent)

  .item-media
    min-width 0 !important
    padding 0 !important
    margin-right 2px !important
    justify-content center

  .selection-dot
    width 6px
    height 6px
    border-radius 50%
    background-color var(--f7-theme-color-alt, #2196f3)
    transition opacity 0.15s ease
</style>
