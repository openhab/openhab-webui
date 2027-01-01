<template>
  <div v-if="line" class="state-line">{{ $t('home.cards.state.' + line.key, line.params) }}</div>
</template>

<style lang="stylus">
.state-line
  margin-top 4px
  max-width calc(340px - 2 * var(--f7-card-header-padding-horizontal))
  font-size 15px
  font-weight 500
  overflow hidden
  text-overflow ellipsis
  white-space nowrap
  // the card can be yellow or light green
  text-shadow 0 0 3px rgba(0, 0, 0, 0.55), 0 1px 1px rgba(0, 0, 0, 0.45)

.text-color-black .state-line
  text-shadow none
</style>

<script setup lang="ts">
import type { StateLine } from './state-line'

defineProps<{ line: StateLine | null }>()
</script>
