<template>
  <div class="thing-status-timeline">
    <div class="timeline-periods">
      <f7-segmented>
        <f7-button v-for="p in periods" :key="p" small :active="period === p" @click="setPeriod(p)">{{ p }}</f7-button>
        <f7-button small :active="period === 'all'" tooltip="The whole statistics period" @click="setPeriod('all')">All</f7-button>
      </f7-segmented>
    </div>
    <div class="timeline-chart">
      <chart
        ref="chart"
        :option="option"
        :theme="isDarkMode ? 'dark' : undefined"
        autoresize
        @datazoom="onDataZoom"
        @rendered="onRendered" />
    </div>
  </div>
</template>

<style lang="stylus">
.thing-status-timeline
  .timeline-periods
    display flex
    justify-content flex-end
    padding 0 12px 4px
    overflow-x auto
    .segmented
      flex-wrap nowrap
      width auto
    .button
      min-width 36px
  .timeline-chart
    height 210px
  .echarts
    width 100%
    height 100%
</style>

<script>
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { CustomChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, TooltipComponent } from 'echarts/components'
import 'echarts/theme/dark.js'
import VChart from 'vue-echarts'

import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import { thingStatusBadgeColor } from '@/components/thing/thing-helpers'
import {
  PERIODS,
  formatDuration,
  formatTimestamp,
  outageStatus,
  periodStart,
  statusSegments,
  statusText
} from '@/pages/health/thing-health'

use([CanvasRenderer, CustomChart, DataZoomComponent, GridComponent, TooltipComponent])

// hex values of the Framework7 colors used for the status badges
const BADGE_COLORS = {
  green: '#4cd964',
  red: '#ff3b30',
  orange: '#ff9500',
  yellow: '#ffcc00',
  gray: '#8e8e93'
}
const CAUSE_COLORS = { OWN: BADGE_COLORS.red, BRIDGE: BADGE_COLORS.orange }

const STATUS_ROW = 0
const OUTAGE_ROW = 1

// draws a bar from the start to the end time of a segment; short segments are kept 2px wide to stay visible and clickable
function renderSegment(params, api) {
  const row = api.value(0)
  const start = api.coord([api.value(1), row])
  const end = api.coord([api.value(2), row])
  const height = api.size([0, 1])[1] * 0.6
  return {
    type: 'rect',
    shape: { x: start[0], y: start[1] - height / 2, width: Math.max(2, end[0] - start[0]), height },
    style: { fill: api.visual('color') }
  }
}

const MAINTENANCE_COLOR = 'rgba(100, 130, 200, 0.2)'

// shades a maintenance window over the full height of the chart
function renderMaintenance(params, api) {
  const start = api.coord([api.value(0), 0])
  const end = api.coord([api.value(1), 0])
  const grid = params.coordSys
  return {
    type: 'rect',
    shape: { x: start[0], y: grid.y, width: Math.max(2, end[0] - start[0]), height: grid.height },
    style: { fill: MAINTENANCE_COLOR }
  }
}

export default {
  components: {
    chart: VChart
  },
  props: {
    thing: { type: Object, required: true },
    now: { type: Number, required: true }
  },
  data() {
    return {
      // the selected period, 'all' for the whole statistics window, or null after zooming manually
      period: 'D',
      periodApplied: false
    }
  },
  computed: {
    periods() {
      // only the periods that are shorter than the statistics window
      return PERIODS.filter((p) => periodStart(p, this.now) > this.thing.windowStart)
    },
    isDarkMode() {
      return useUIOptionsStore().darkMode === 'dark'
    },
    statusData() {
      return statusSegments(this.thing.transitions || [], this.thing.windowStart, this.now).map((segment) => ({
        value: [STATUS_ROW, segment.start, segment.end],
        itemStyle: { color: BADGE_COLORS[thingStatusBadgeColor(segment.statusInfo)] || BADGE_COLORS.gray },
        statusInfo: segment.statusInfo
      }))
    },
    outageData() {
      return (this.thing.outages || []).map((outage) => ({
        value: [OUTAGE_ROW, outage.start, outage.end || this.now],
        itemStyle: { color: CAUSE_COLORS[outage.cause] },
        outage
      }))
    },
    maintenanceData() {
      return (this.thing.maintenance || []).map((occurrence) => ({
        value: [Math.max(occurrence.start, this.thing.windowStart), Math.min(occurrence.end, this.now)],
        maintenance: occurrence
      }))
    },
    option() {
      return {
        backgroundColor: this.isDarkMode ? '#121212' : undefined,
        animation: false,
        grid: { left: 70, right: 20, top: 10, bottom: 70 },
        tooltip: { trigger: 'item', confine: true, formatter: (params) => this.tooltip(params.data) },
        dataZoom: [
          { type: 'inside', filterMode: 'weakFilter' },
          { type: 'slider', filterMode: 'weakFilter', bottom: 10, height: 20, labelFormatter: (value) => this.formatDate(value) }
        ],
        xAxis: { type: 'time', min: this.thing.windowStart, max: this.now },
        yAxis: {
          type: 'category',
          data: ['Status', 'Outages'],
          inverse: true,
          axisTick: { show: false },
          splitLine: { show: true }
        },
        series: [
          { type: 'custom', clip: true, renderItem: renderMaintenance, encode: { x: [0, 1] }, data: this.maintenanceData },
          { type: 'custom', clip: true, renderItem: renderSegment, encode: { x: [1, 2], y: 0 }, data: this.statusData },
          { type: 'custom', clip: true, renderItem: renderSegment, encode: { x: [1, 2], y: 0 }, data: this.outageData }
        ]
      }
    }
  },
  created() {
    if (!this.periods.includes(this.period)) this.period = 'all'
  },
  watch: {
    option() {
      // keep showing the latest part of the selected period when the data is updated
      this.periodApplied = false
    }
  },
  methods: {
    setPeriod(period) {
      this.period = period
      this.applyPeriod()
    },
    applyPeriod() {
      const chart = this.$refs.chart
      if (!chart || !this.period) return
      const start = this.period === 'all' ? this.thing.windowStart : Math.max(this.thing.windowStart, periodStart(this.period, this.now))
      chart.dispatchAction({ type: 'dataZoom', startValue: start, endValue: this.now })
    },
    onRendered() {
      if (this.periodApplied) return
      this.periodApplied = true
      this.applyPeriod()
    },
    onDataZoom(event) {
      // zooming for a period sets times, while the slider and mouse wheel set percentages; dispatched zoom actions
      // can be deferred by echarts, so the event cannot be attributed by the time it arrives
      const zoom = event.batch ? event.batch[0] : event
      if (zoom.startValue === undefined) this.period = null
    },
    formatDate(millis, withMilliseconds = false) {
      return formatTimestamp(millis, useRuntimeStore().locale, withMilliseconds)
    },
    escape(text) {
      const element = document.createElement('div')
      element.textContent = text
      return element.innerHTML
    },
    tooltip(data) {
      if (data.maintenance) {
        const { label, start, end } = data.maintenance
        return [
          `<b>Maintenance window</b> ${this.escape(label)}`,
          `${this.formatDate(start)} – ${this.formatDate(end)}`,
          'Outages that start and end in it are not counted'
        ].join('<br>')
      }
      const [, start, end] = data.value
      const ongoing = data.outage ? !data.outage.end : end === this.now
      const lines = []
      if (data.outage) {
        lines.push(`<b>${data.outage.cause === 'BRIDGE' ? 'Outage caused by the bridge' : 'Outage caused by the thing'}</b>`)
        const status = outageStatus(data.outage, this.thing.transitions || [])
        if (status) lines.push(this.escape(statusText(status)))
      } else {
        const { status, statusDetail, description } = data.statusInfo
        lines.push(`<b>${this.escape(status)}</b>${statusDetail !== 'NONE' ? ' ' + this.escape(statusDetail) : ''}`)
        if (description) lines.push(this.escape(description))
      }
      const withMilliseconds = end - start < 3000
      lines.push(`${this.formatDate(start, withMilliseconds)} – ${ongoing ? 'now' : this.formatDate(end, withMilliseconds)}`)
      lines.push(`${formatDuration(end - start, 3000)}${ongoing ? ' (ongoing)' : ''}`)
      return lines.join('<br>')
    }
  }
}
</script>
