<template>
  <model-card type="equipment" :context="context" :element="element" header-height="150px">
    <template #glance>
      <div v-if="'glance' in slots" class="display-flex flex-direction-column align-items-flex-start">
        <generic-widget-component
          v-for="(slotComponent, idx) in slots.glance"
          :context="childContext(slotComponent)"
          :key="'glance-' + idx" />
      </div>
      <state-line v-else-if="devices.length" :line="stateLine" />
    </template>
    <div class="card-content-padding">
      <generic-widget-component :context="listContext" />
      <p>
        <f7-button fill round large card-close :color="color" class="margin-horizontal" :text="$t('home.cards.close')" />
      </p>
    </div>
  </model-card>
</template>

<style lang="stylus" scoped>
.equipment-card
  height 150px
</style>

<script>
import { computed } from 'vue'
import { useWidgetContext } from '@/components/widgets/useWidgetContext'
import { equipmentListComponent } from '@/components/widgets/standard/list/default-list-item'
import CardMixin from './card-mixin'
import StateLine from './glance/state-line.vue'
import { cardDevices, equipmentLine } from './glance/equipment-line'
import ModelCard from './model-card.vue'

import { useStatesStore } from '@/js/stores/useStatesStore'

export default {
  mixins: [CardMixin],
  props: {
    context: Object,
    tabContext: Object,
    element: Object
  },
  components: {
    ModelCard,
    StateLine
  },
  data() {
    return {
      type: 'equipment'
    }
  },
  setup(props) {
    const { config, childContext, slots } = useWidgetContext(computed(() => props.context))
    return { config, childContext, slots }
  },
  computed: {
    devices() {
      if (this.config.disableState || this.tabContext?.disableState || 'header' in this.slots) return []
      return cardDevices(this.element?.equipment ?? [])
    },
    stateLine() {
      return equipmentLine(this.devices, (name) => this.context.store[name].state)
    },
    listContext() {
      const contextLabelDefaults = { contextLabelSource: 'path' }
      return {
        store: useStatesStore().trackedItems,
        component: equipmentListComponent(this.element.equipment, { ...contextLabelDefaults, ...this.tabContext }, false)
      }
    }
  }
}
</script>
