<template>
  <oh-chart-component ref="chart" :context="context" @update:period="$emit('update:period', $event)" />
</template>

<script>
import { OhChartDefinition } from '@/assets/definitions/widgets/system'
import { defineAsyncComponent } from 'vue'

export default {
  components: {
    'oh-chart-component': defineAsyncComponent(() => import('./oh-chart-component.vue'))
  },
  props: {
    context: Object
  },
  emits: ['update:period'],
  widget: OhChartDefinition,
  methods: {
    forceRerender() {
      this.$refs.chart.forceRerender()
    }
  }
}
</script>
