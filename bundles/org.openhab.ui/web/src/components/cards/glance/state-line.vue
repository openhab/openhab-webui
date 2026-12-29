<template>
  <div v-if="line" class="state-line">{{ $t('home.cards.state.' + line.key, line.params) }}</div>
</template>

<style lang="stylus">
.state-line
  margin-top 4px
  max-width calc(340px - 2 * var(--f7-card-header-padding-horizontal))
  font-size 15px
  font-weight normal
  overflow hidden
  text-overflow ellipsis
  white-space nowrap
</style>

<script setup lang="ts">
import type { StateLine } from './state-line'

defineProps<{ line: StateLine | null }>()
</script>
