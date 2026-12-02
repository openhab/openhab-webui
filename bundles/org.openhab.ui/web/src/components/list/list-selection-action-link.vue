<template>
  <div class="list-selection-action-item">
    <f7-link v-if="theme.md" v-bind="$attrs" :class="{ disabled }" icon-color="white" />
    <f7-link v-else v-bind="$attrs" :class="{ disabled }">
      <span class="action-label">{{ text }}</span>
      <span v-if="count !== undefined">[{{ count }}]</span>
    </f7-link>
  </div>
</template>

<style lang="stylus" scoped>
.disabled
  color: gray

.list-selection-action-item
  container-type inline-size
  width min-content
  flex 1 1 auto
  min-width 40px

@container (max-width: 120px)
  .action-label
    display none
</style>

<script setup lang="ts">
/**
 * List selection action link component.
 * Renders a link with optional count and disabled state.
 */
import { theme } from 'framework7-vue'
import { computed } from 'vue'

// --- Defines ---
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  text: string
  count?: number
}>()

// --- Computed ---
const disabled = computed(() => props.count === 0)
</script>
