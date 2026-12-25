<template>
  <div v-if="ready" class="disable-user-select model-tab">
    <div v-for="(elements, idx) in groups" :key="idx">
      <f7-block-title v-if="elements.length > 0 && elements[0].separator" medium>
        {{ elements[0].separator }}
      </f7-block-title>
      <div v-if="elements.length > 0" class="model-cards-section">
        <div v-for="(element, idx) in elements.filter((e) => !isCardExcluded(e))" :key="idx" :data-card-key="element.key">
          <location-card
            v-if="type === 'locations' && !element.separator && (element.equipment.length > 0 || element.properties.length > 0)"
            :key="element.key"
            :element="element"
            :context="cardContext(element)"
            :parent-location="parentLocationName(element.item)"
            :tab-context="tabContext(type)" />
          <equipment-card
            v-if="type === 'equipment' && !element.separator"
            :key="element.key"
            :element="element"
            :context="cardContext(element)"
            :tab-context="tabContext(type)" />
          <property-card
            v-if="type === 'properties' && !element.separator"
            :key="element.key"
            :element="element"
            :context="cardContext(element)"
            :tab-context="tabContext(type)" />
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="stylus">
.model-tab > div:not(:has(.model-card))
  display none

.model-cards-section
  justify-content center
  margin-top 2rem
  margin-left calc(0.5 * var(--f7-card-expandable-margin-horizontal))
  margin-right calc(0.5 * var(--f7-card-expandable-margin-horizontal))
  .card
    margin-left calc(0.5 * var(--f7-card-expandable-margin-horizontal))
    margin-right calc(0.5 * var(--f7-card-expandable-margin-horizontal))

@media (--media-MD-down)
  .model-cards-section
    padding-left var(--f7-safe-area-left)
    padding-right var(--f7-safe-area-right)

@media (--media-SM-up)
  .model-cards-section
    display flex
    flex-wrap wrap

  .model-cards-section .card
    flex-shrink 10
    min-width 0

@media (--media-SM-only)
  .model-cards-section .card
    width 340px
    margin-top 0

  .model-cards-section .card:nth-child(n + 3)
    margin-top 0

@media (--media-MD-up)
  .model-cards-section
    .card
      width 340px
      margin-top 0

  .model-cards-section .card:nth-child(n + 3)
    margin-top 0

  // hide scrollbar
  .card-expandable.card-opened .card-content
      overflow-y scroll
      scrollbar-width none /* Firefox */
      -ms-overflow-style none  /* IE 10+ */

  .card-expandable.card-opened .card-content::-webkit-scrollbar /* WebKit */
      width 0
      height 0
</style>

<script>
import cardGroups from './homecards-grouping'
import LocationCard from '../../components/cards/location-card.vue'
import EquipmentCard from '../../components/cards/equipment-card.vue'
import PropertyCard from '../../components/cards/property-card.vue'

import { useStatesStore } from '@/js/stores/useStatesStore'
import { useModelStore } from '@/js/stores/useModelStore'
import { cardRequest } from '@/js/topbar/card-request'
import { f7 } from 'framework7-vue'

export default {
  props: {
    type: String,
    page: Object
  },
  components: {
    LocationCard,
    EquipmentCard,
    PropertyCard
  },
  setup() {
    return { cardRequest }
  },
  watch: {
    'cardRequest.n'() {
      this.openRequestedCard()
    },
    // after the cards are drawn
    ready: {
      handler() {
        this.openRequestedCard()
      },
      flush: 'post'
    }
  },
  mounted() {
    this.openRequestedCard()
  },
  beforeUnmount() {
    clearTimeout(this.cardWait)
  },
  computed: {
    ready() {
      return useModelStore().ready
    },
    groups() {
      return cardGroups(useModelStore(), this.type, this.page)
    }
  },
  methods: {
    // the house bar asks for the card of a chip
    openRequestedCard(attempt = 0) {
      clearTimeout(this.cardWait)
      const request = this.cardRequest
      if (!request.key || request.tab !== this.type || !this.ready) return
      const el = this.$el?.querySelector?.(`[data-card-key="${CSS.escape(request.key)}"] .card-expandable`)
      if (el) {
        request.key = ''
        f7.card.open(el)
      } else if (attempt < 15) {
        // a card whose visibility depends on an Item state is drawn once that state arrives
        this.cardWait = setTimeout(() => this.openRequestedCard(attempt + 1), 200)
      } else {
        request.key = ''
      }
    },
    isCardExcluded(card) {
      if (!card.key) return
      const page = this.page
      const type = this.type
      const excludedCards =
        page &&
        page.slots &&
        page.slots[type] &&
        page.slots[type][0] &&
        page.slots[type][0].config &&
        page.slots[type][0].config.excludedCards
          ? page.slots[type][0].config.excludedCards
          : []
      const excludedIdx = excludedCards.indexOf(card.key)
      return excludedIdx >= 0
    },
    cardContext(element) {
      let context = {
        component: element.card || {
          component: this.type === 'locations' ? 'oh-location-card' : this.type === 'equipment' ? 'oh-equipment-card' : 'oh-property-card',
          config: {}
        },
        store: useStatesStore().trackedItems
      }
      const page = this.page
      const type = this.type
      if (
        page &&
        page.slots &&
        page.slots[type] &&
        page.slots[type][0] &&
        page.slots[type][0].config &&
        page.slots[type][0].config.badges
      ) {
        context.badgeOverrides = page.slots[type][0].config.badges
      }
      return context
    },
    parentLocationName(item) {
      return item.parent ? item.parent.label || item.parent.name : ''
    },
    tabContext(type) {
      const page = this.page
      if (page && page.slots && page.slots[type] && page.slots[type][0] && page.slots[type][0].config) {
        return page.slots[type][0].config
      } else {
        return {}
      }
    }
  }
}
</script>
