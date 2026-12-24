<template>
  <f7-sheet :style="modalStyle" :swipe-to-close="swipeToClose" :swipe-handler="swipeHandler">
    <f7-toolbar>
      <div class="left padding-left">
        {{ context.component.config && context.component.config.label ? context.component.config.label : '' }}
      </div>
      <div class="right">
        <f7-link sheet-close> Close </f7-link>
      </div>
    </f7-toolbar>

    <component :is="componentType" v-if="visibleToCurrentUser" :context="context" :class="{ notready: !ready }" />
    <empty-state-placeholder
      v-if="page && !visibleToCurrentUser"
      icon="multiply_circle_fill"
      title="page.unavailable.title"
      text="page.unavailable.text" />
  </f7-sheet>
</template>

<style lang="stylus">
.notready
  visibility hidden
</style>

<script>
import modal from './modal-mixin'
import EmptyStatePlaceholder from '@/components/empty-state-placeholder.vue'
import { useViewArea } from '@/js/composables/useViewArea.ts'

export default {
  mixins: [modal],
  components: {
    EmptyStatePlaceholder
  },
  props: {
    uid: String,
    el: Object,
    modalConfig: Object
  },
  computed: {
    swipeToClose() {
      return this.context.component?.config?.swipeToClose === true
    },
    swipeHandler() {
      // Limit the gesture to the toolbar by default, so it does not interfere with scrolling, sliders etc. in the content
      return this.context.component?.config?.swipeHandler || '.toolbar'
    }
  },
  setup() {
    useViewArea()
  }
}
</script>
