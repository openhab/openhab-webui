<template>
  <f7-chip v-if="type === 'alarms' && reduce > 0" class="alarm-badge" color="red" icon-f7="exclamationmark_triangle_fill">
    {{ reduce }}
  </f7-chip>
  <span
    v-else
    v-show="reduce || (type === 'lock' && allKnown)"
    class="padding-right location-status-badge"
    :class="{ invert: invertColor }">
    <oh-icon
      v-if="config.icon.indexOf('oh:') === 0 && reduce > 0"
      :key="type"
      :icon="config.icon.replace('oh:', '')"
      :state="config.state"
      class="oh-icon-badge"
      width="20"
      height="20" />
    <f7-icon
      v-else-if="config.icon.indexOf('f7:') === 0"
      :f7="config.icon.replace('f7:', '')"
      :color="invertColor ? 'black' : 'white'"
      class="f7-icon-badge"
      size="20" />
    <oh-icon
      v-if="config.icon.indexOf('oh:') === 0 && config.stateOff && reduce < 1"
      :key="type + 'off'"
      :icon="config.icon.replace('oh:', '')"
      :state="config.stateOff"
      class="oh-icon-badge"
      width="20"
      height="20" />
    <span v-show="reduce > 1" class="glance-label">{{ reduce }}</span>
  </span>
</template>

<style lang="stylus">
.alarm-badge
  vertical-align top !important
  margin-right 7px
  margin-top 0
.ios .alarm-badge
  margin-top -2px
.md .alarm-badge
  margin-top -7px
.location-status-badge
  .oh-icon-badge
    filter brightness(100)
  &.invert .oh-icon-badge
    filter brightness(0)
  .f7-icon-badge
    line-height 20px
    margin-top -7px
  .glance-label
    line-height 20px
    vertical-align top
</style>

<script>
import { isActiveState, statusPoints } from '../status-points'
import expr from 'jse-eval'

export default {
  props: {
    element: Object,
    type: String,
    badgeOverrides: Object,
    invertColor: Boolean,
    store: Object
  },
  data() {
    return {
      badgeConfigs: {
        alarms: { icon: 'f7:exclamationmark_triangle_fill' },
        battery: { icon: 'f7:battery_25', state: 'on' },
        lights: { icon: 'oh:lightbulb' },
        windows: { icon: 'oh:window', state: 'open' },
        doors: { icon: 'oh:door', state: 'open' },
        garagedoors: { icon: 'oh:garagedoor', state: 'open' },
        blinds: { icon: 'oh:cinemascreen', state: '100' },
        presence: { icon: 'oh:motion', state: 'on' },
        lock: { icon: 'oh:lock', state: 'open', stateOff: 'closed' },
        climate: { icon: 'oh:climate', state: 'on' },
        screens: { icon: 'f7:tv' },
        projectors: { icon: 'f7:videocam_fill' },
        speakers: { icon: 'f7:speaker_2_fill' }
      },
      exprAst: null
    }
  },
  computed: {
    config() {
      if (this.badgeOverrides) {
        const badges = Object.assign({}, this.badgeConfigs)
        const override = this.badgeOverrides[this.type]
        if (override && override.badge) {
          return Object.assign(badges[this.type], override.badge)
        }
      }
      return this.badgeConfigs[this.type]
    },
    query() {
      return statusPoints(this.type, this.element)
    },
    map() {
      // Make sure items are only counted once
      const itemNames = [...new Set(this.query.map((item) => item.name))]
      return itemNames.map((itemName) => this.store[itemName].state)
    },
    allKnown() {
      // '-' is the state of an Item until the first one arrives
      return this.map.length > 0 && !this.map.some((state) => state === '-' || /^(null|undef|unknown)$/i.test(state))
    },
    reduce() {
      const ast = this.overrideExpression()
      if (ast) {
        return this.map.filter((state) => expr.evaluate(ast, { state, Number })).length
      }
      return this.map.filter((state) => isActiveState(this.type, state)).length
    }
  },
  methods: {
    overrideExpression() {
      if (this.badgeOverrides && !this.exprAst) {
        const override = this.badgeOverrides[this.type]
        if (override && override.expression) {
          this.exprAst = expr.parse(override.expression)
        }
      }
      return this.exprAst
    }
  }
}
</script>
