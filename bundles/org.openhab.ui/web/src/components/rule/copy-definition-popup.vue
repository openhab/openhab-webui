<template>
  <f7-popup v-model:opened="opened" class="copy-definition-popup" backdrop closeOnEscape>
    <div class="popup-content-wrapper page-content">
      <f7-block-title>{{ title }}</f7-block-title>
      <f7-block>
        <p>Select the format to copy to clipboard</p>
        <div class="copy-dialog-actions">
          <f7-button fill class="copy-dialog-button" @click="close" color="gray">Cancel</f7-button>
          <span class="copy-dialog-button-wrapper" :title="dslTooltip">
            <f7-button fill class="copy-dialog-button" :disabled="!canDsl" color="teal" @click="emit('export-dsl')"> DSL </f7-button>
          </span>
          <split-button
            label="YAML"
            color="blue"
            filled
            dialog
            :items="yamlItems"
            :disabled="!canYaml"
            :tooltip="yamlTooltip"
            @action="emit('export-yaml')"
            @select="emit('select-yaml', $event)" />
        </div>
      </f7-block>
    </div>
  </f7-popup>
</template>

<script setup lang="ts">
import SplitButton from '@/components/util/split-button.vue'

interface SplitButtonItem {
  value: string | number
  title: string
  disabled?: boolean
  tooltip?: string
}

const opened = defineModel<boolean>('opened', { required: true })

withDefaults(
  defineProps<{
    title?: string
    canDsl: boolean
    dslTooltip: string
    canYaml: boolean
    yamlTooltip: string
    yamlItems: SplitButtonItem[]
  }>(),
  {
    title: 'Copy Rule File Definition'
  }
)

const emit = defineEmits<{
  (e: 'export-dsl'): void
  (e: 'export-yaml'): void
  (e: 'select-yaml', value: string | number): void
}>()

function close() {
  opened.value = false
}
</script>

<style lang="stylus">
.popup
  &.copy-definition-popup
    @media (--media-SM-up) and (min-height: 630px)
      width auto
      max-width 450px
      height auto
      max-height 80vh
      top 50%
      left 50%
      overflow-y auto
      margin 0
      transition-property transform, margin-left, top
      .block-title
        font-size calc(var(--f7-block-title-font-size) + 3px)
      &.modal-in
        transform translate3d(-50%, -50%, 0)
      --f7-popup-bg-color var(--f7-dialog-bg-color)
      background var(--f7-dialog-bg-color)
      border-radius var(--f7-dialog-border-radius)
      box-shadow var(--f7-dialog-box-shadow)

    .copy-dialog-actions
      display flex
      flex-direction row
      align-items center
      justify-content center
      flex-wrap nowrap
      gap 10px

      .copy-dialog-button
        height var(--f7-dialog-button-height, 44px)
        font-size var(--f7-dialog-button-font-size, 14px)
        font-weight var(--f7-dialog-button-font-weight, 500)
        line-height var(--f7-dialog-button-height, 44px)
        text-transform var(--f7-dialog-button-text-transform)
        min-width 64px

      .copy-dialog-button-wrapper
        flex 0 0 auto

      .split-button-container
        flex 0 0 auto
</style>
