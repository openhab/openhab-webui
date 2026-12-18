<template>
  <f7-page class="analyzer-content">
    <f7-navbar>
      <oh-nav-content :title="titleDisplayText" :menu-icon="false" :back-link="t('analyzer.back')" :f7router>
        <template #right>
          <f7-link v-if="userStore.isAdmin()" popover-open=".save-popover">Save</f7-link>
          <f7-popover class="save-popover" close-on-backdrop-click close-on-escape>
            <f7-list>
              <f7-list-item
                v-if="editableItems.size > 0"
                link="#"
                popover-close
                title="Save item(s) analyzer settings"
                no-chevron
                @click="saveItemSettings" />
              <f7-list-item link="#" popover-close title="Save as Chart Page" no-chevron @click="savePage" />
            </f7-list>
          </f7-popover>
        </template>
      </oh-nav-content>
    </f7-navbar>

    <f7-toolbar bottom>
      <span />
      <f7-link class="right controls-link padding-right" ref="detailsLink" @click="openControls">
        {{ t('analyzer.controls') }}&nbsp;<f7-icon f7="chevron_up" />
      </f7-link>
      <f7-link v-if="'orientation' in coordSettings" color="theme-alt" icon-f7="crop_rotate" @click="toggleOrientation" />
      <span v-else />
    </f7-toolbar>

    <!-- wrap inside a div so Vue knows where to render oh-chart-page on rerender -->
    <div class="chart-container">
      <oh-chart-page
        v-if="showChart"
        class="analyzer-chart"
        :class="{ 'sheet-opened': controlsOpened }"
        :key="chartKey"
        :context="context"
        @update:period="(coordSettings as TimeCoordSettings).period = $event" />
      <empty-state-placeholder
        v-else-if="invalidConfiguration"
        icon="exclamationmark"
        :title="t('analyzer.invalid-configuration.title')"
        :text="t('analyzer.invalid-configuration.text')" />
    </div>

    <!-- analyzer controls -->
    <f7-sheet
      class="analyzer-controls"
      ref="controlsSheet"
      :backdrop="false"
      :close-on-escape="true"
      :opened="controlsOpened"
      @sheet:closed="controlsOpened = false">
      <f7-page>
        <f7-toolbar tabbar :bottom="true">
          <f7-link class="padding-left padding-right" tab-link="#tab-series" tab-link-active :text="t('analyzer.series')" />
          <f7-link class="padding-left padding-right" tab-link="#tab-coords" :text="t('analyzer.coords')" />
          <f7-link class="padding-left padding-right" tab-link="#tab-ranges" :text="t('analyzer.ranges')" />
          <div class="right">
            <f7-link sheet-close class="padding-right">
              <f7-icon f7="chevron_down" />
            </f7-link>
          </div>
        </f7-toolbar>

        <!-- series controls tab -->
        <f7-tabs>
          <f7-tab id="tab-series" class="no-margin no-padding" tab-active>
            <f7-row>
              <f7-col :width="100" />
              <f7-col :width="100">
                <div class="card data-table">
                  <div class="card-header no-padding" style="min-height: auto">
                    <f7-list style="width: 100%">
                      <f7-list-group>
                        <item-picker
                          :key="itemsPickerKey"
                          label="Items"
                          name="items-to-analyze"
                          :value="itemNames"
                          @input="updateItems"
                          :multiple="true" />
                      </f7-list-group>
                    </f7-list>
                    <!-- <div class="data-table-title">Options</div> -->
                  </div>
                  <div class="card-content">
                    <table>
                      <thead>
                        <tr>
                          <th class="label-cell">
                            {{ t('analyzer.series.table.header.label') }}
                          </th>
                          <th class="label-cell">
                            {{ t('analyzer.series.table.header.type') }}
                          </th>
                          <th class="label-cell">
                            {{ t('analyzer.series.table.header.axis') }}
                          </th>
                          <th class="label-cell">
                            {{ t('analyzer.series.table.header.markers') }}
                          </th>
                          <th class="label-cell">
                            <span v-if="'auxColumn' in coordSettings">{{
                              t('analyzer.series.table.header.' + coordSettings.auxColumn)
                            }}</span>
                            <span v-else />
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="(options, idx) in seriesOptions" :key="idx">
                          <td class="label-cell">
                            <div class="input">
                              <input type="text" v-model.lazy="options.name" style="min-width: 150px" />
                            </div>
                          </td>
                          <td class="label-cell">
                            <f7-segmented round>
                              <f7-button
                                v-for="type in options.typeOptions"
                                small
                                outline
                                :key="type"
                                style="width: auto"
                                :fill="options.type === type"
                                @click="changeSeriesType(options, type)"
                                :text="t('analyzer.series.table.type.' + type)" />
                            </f7-segmented>
                          </td>
                          <td class="label-cell">
                            <f7-segmented v-if="'showAxesOptions' in options && options.showAxesOptions" round>
                              <f7-button
                                v-for="(axis, $idx) in (coordSettings as TimeCoordSettings | AggregateCoordSettings).valueAxesOptions"
                                :key="$idx"
                                small
                                outline
                                style="width: auto"
                                :fill="(options as TimeSeriesOptions | AggregateSeriesOptions).valueAxisIndex === $idx"
                                @click="(options as TimeSeriesOptions | AggregateSeriesOptions).valueAxisIndex = $idx">
                                {{ axis.unit }}
                              </f7-button>
                            </f7-segmented>
                            <span v-else>{{ t('analyzer.series.table.na') }}</span>
                          </td>
                          <td class="label-cell">
                            <f7-link
                              v-if="'marker' in options"
                              @click="chooseMarkers(options as TimeSeriesOptions | AggregateSeriesOptions)">
                              {{ (options as TimeSeriesOptions | AggregateSeriesOptions).marker || 'none' }}
                            </f7-link>
                            <span v-else>{{ t('analyzer.series.table.na') }}</span>
                          </td>
                          <td class="label-cell">
                            <f7-link v-if="'aggregation' in options" @click="chooseAggregation(options as AggregateSeriesOptions)">
                              {{
                                (options as AggregateSeriesOptions).aggregation
                                  ? t('analyzer.aggregations.' + (options as AggregateSeriesOptions).aggregation)
                                  : 'none'
                              }}
                            </f7-link>
                            <span v-else />
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </f7-col>
            </f7-row>
          </f7-tab>

          <!-- coordinates control tab -->
          <f7-tab id="tab-coords" class="no-margin">
            <f7-row>
              <f7-col :width="100" :medium="50" class="margin-bottom">
                <f7-block-header>{{ t('analyzer.coords.period') }}</f7-block-header>
                <f7-segmented strong class="margin-bottom">
                  <f7-button
                    :active="coordSettings.chartType === ChartType.dynamic"
                    @click="changeChartType(ChartType.dynamic)"
                    :text="t('analyzer.coords.period.dynamic')" />
                  <f7-button
                    :active="coordSettings.chartType !== ChartType.dynamic"
                    @click="changeChartType(ChartType.day)"
                    :text="t('analyzer.coords.period.fixed')" />
                </f7-segmented>
                <f7-segmented v-if="coordSettings.chartType !== ChartType.dynamic">
                  <f7-button
                    v-for="type in [ChartType.day, ChartType.isoWeek, ChartType.week, ChartType.month, ChartType.year]"
                    :key="type"
                    :disabled="!coordSettings.typeOptions.includes(type)"
                    :active="coordSettings.chartType === type"
                    @click="changeChartType(type)"
                    :text="t('analyzer.coords.period.' + type)" />
                </f7-segmented>
              </f7-col>
              <f7-col :width="100" :medium="50" class="margin-bottom">
                <f7-block-header>{{ t('analyzer.coords.coordSystem') }}</f7-block-header>
                <f7-segmented strong class="margin-bottom">
                  <f7-button
                    v-for="cs in CoordSystemsName"
                    :key="cs"
                    :disabled="coordSettings.chartType === ChartType.dynamic"
                    :active="coordSystemName === cs"
                    @click="changeCoordSystem(cs)"
                    :text="t('analyzer.coords.coordSystem.' + cs)" />
                </f7-segmented>
                <f7-segmented v-if="'dimensions' in coordSettings">
                  <f7-button
                    :active="dimensions === 1"
                    @click="changeAggregateDimensions(1)"
                    :text="t('analyzer.coords.coordSystem.aggregate.1dimension')" />
                  <f7-button
                    :active="dimensions === 2"
                    @click="changeAggregateDimensions(2)"
                    :text="t('analyzer.coords.coordSystem.aggregate.2dimensions')" />
                </f7-segmented>
              </f7-col>
              <f7-col width="100" class="margin-top display-flex justify-content-center margin-bottom">
                <f7-button
                  v-if="'orientation' in coordSettings"
                  round
                  raised
                  fill
                  color="black"
                  icon-f7="crop_rotate"
                  icon-size="20"
                  @click="toggleOrientation">
                  {{ t('analyzer.coords.rotate') }}
                </f7-button>
              </f7-col>
            </f7-row>
          </f7-tab>

          <!-- ranges control tab -->
          <f7-tab id="tab-ranges" class="no-margin no-padding">
            <f7-row v-if="'visualMap' in coordSettings && (dimensions === 2 || coordSystemName === CoordSystemsName.calendar)">
              <f7-col :width="100" :medium="50">
                <f7-list class="no-margin-vertical">
                  <f7-list-item divider>
                    {{ t('analyzer.ranges.visualPalette') }}
                  </f7-list-item>
                  <f7-list-item
                    v-for="palette in OhChartVisualmap.PresetPalette"
                    :key="palette"
                    radio
                    name="visualMap.palette"
                    :checked="coordSettings.visualMap.palette === palette"
                    @change="changeVisualMapPalette(palette as OhChartVisualmap.PresetPalette)">
                    {{ t('analyzer.ranges.visualPalette.' + palette) }}
                  </f7-list-item>
                </f7-list>
              </f7-col>
              <f7-col :width="100" :medium="50">
                <f7-list class="no-margin-vertical" inline-labels no-hairlines-md>
                  <f7-list-item divider>
                    {{ t('analyzer.ranges.range') }}
                  </f7-list-item>
                  <f7-list-input
                    :label="t('analyzer.ranges.range.min')"
                    :value="coordSettings.visualMap.min"
                    type="number"
                    @input="coordSettings.visualMap.min = $event.target.value"
                    placeholder="Auto"
                    clear-button />
                  <f7-list-input
                    :label="t('analyzer.ranges.range.max')"
                    :value="coordSettings.visualMap.max"
                    type="number"
                    @input="coordSettings.visualMap.max = $event.target.value"
                    placeholder="Auto"
                    clear-button />
                  <f7-list-item divider>
                    {{ t('analyzer.ranges.range.type') }}
                  </f7-list-item>
                  <f7-list-item
                    v-for="type in ['continuous', 'piecewise']"
                    :key="type"
                    radio
                    name="type"
                    :checked="coordSettings.visualMap.type === type"
                    @change="changeVisualMapType(type as OhChartVisualmap.Type)">
                    {{ t('analyzer.ranges.range.type.' + type) }}
                  </f7-list-item>
                </f7-list>
              </f7-col>
            </f7-row>
            <f7-row v-else-if="'valueAxesOptions' in coordSettings && coordSettings.valueAxesOptions?.length > 0">
              <f7-col :width="100">
                <div class="card data-table">
                  <div class="card-header">
                    {{ t('analyzer.ranges.valueAxes') }}
                  </div>
                  <div class="card-content">
                    <table>
                      <thead>
                        <tr>
                          <th class="label-cell">
                            {{ t('analyzer.ranges.valueAxes.table.header.label') }}
                          </th>
                          <th class="label-cell">
                            {{ t('analyzer.ranges.valueAxes.table.header.min') }}
                          </th>
                          <th class="label-cell">
                            {{ t('analyzer.ranges.valueAxes.table.header.max') }}
                          </th>
                          <th class="label-cell">
                            {{ t('analyzer.ranges.valueAxes.table.header.scale') }}
                          </th>
                          <th class="label-cell">
                            {{ t('analyzer.ranges.valueAxes.table.header.split') }}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="axis in coordSettings?.valueAxesOptions" :key="axis.unit">
                          <td class="label-cell">
                            <div class="input">
                              <input type="text" v-model.lazy="axis.name" style="min-width: 150px" />
                            </div>
                          </td>
                          <td class="label-cell">
                            <div class="input">
                              <input
                                type="number"
                                v-model.lazy="axis.min"
                                style="min-width: 100px"
                                :placeholder="t('analyzer.ranges.valueAxes.placeholder.auto')" />
                            </div>
                          </td>
                          <td class="label-cell">
                            <div class="input">
                              <input
                                type="number"
                                v-model.lazy="axis.max"
                                style="min-width: 100px"
                                :placeholder="t('analyzer.ranges.valueAxes.placeholder.auto')" />
                            </div>
                          </td>
                          <td class="label-cell">
                            <f7-checkbox
                              :checked="axis.scale ? true : null"
                              @change="(evt: Event) => (axis.scale = (evt.target as HTMLInputElement).checked)" />
                          </td>
                          <td class="label-cell">
                            <f7-link @click="chooseAxisSplit(axis)">
                              {{ axis.split || 'none' }}
                            </f7-link>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </f7-col>
            </f7-row>
          </f7-tab>
        </f7-tabs>
      </f7-page>
    </f7-sheet>
  </f7-page>
</template>

<style lang="stylus">
.analyzer-controls
  --f7-theme-color var(--oh-theme-alt-color)
  --f7-theme-color-rgb var(--oh-theme-alt-color-rgb)
  --f7-theme-color-tint var(--oh-theme-alt-color-tint)
  --f7-block-margin-vertical 16px
  z-index 11000
  .tabs .tab
    padding-left calc(var(--f7-block-padding-horizontal) + var(--f7-safe-area-left))
    padding-right calc(var(--f7-block-padding-horizontal) + var(--f7-safe-area-right))
.md .analyzer-controls .toolbar .link
  width 28%
</style>

<script lang="ts">
/*
  Analyzer page for ad-hoc charting and data analysis.

  There are separate chart-<coord-system>.ts files that implement the methods defined for each CoordSystem interface.
  These include methods to init the coord system settings, init the axes, init a series for an item on that coorsystem
  and finally, generate the chart page.
 */

import { nextTick, defineAsyncComponent } from 'vue'
import { getDevice, type Sheet } from 'framework7'
import { f7, theme } from 'framework7-vue'
import { mapStores } from 'pinia'

import ItemPicker from '@/components/config/controls/item-picker.vue'
import EmptyStatePlaceholder from '@/components/empty-state-placeholder.vue'
import ChartTime from './chart-time'
import ChartAggregate, { type AggregateCoordSettings, type AggregateSeriesOptions } from './chart-aggregate'
import ChartCalendar from './chart-calendar'

import { useUserStore } from '@/js/stores/useUserStore'
import { useComponentsStore } from '@/js/stores/useComponentsStore'

import * as api from '@/api'

import { useI18n } from 'vue-i18n'
import { loadLocaleMessages } from '@/js/i18n'
import {
  type CoordSettings,
  Marker,
  ValueAxisSplitOptions,
  type CoordSystem,
  type SeriesOptions,
  type SeriesType,
  type ValueAxisOptions,
  CoordSystemsName,
  type AnalyzerMetadataConfig
} from './types'
import { AggregationFunction, ChartType, Orient, OhChartVisualmap, PeriodType } from '@/types/components/widgets'
import type { TimeCoordSettings, TimeSeriesOptions } from './chart-time'
import type { CalendarSeriesOptions } from './chart-calendar'
import { showToast } from '@/js/dialog-promises'
import type { Framework7Events } from '@/types/framework7-extensions'
import { validateAnalyzerConfig, isMarker, isAggregationFunction, getYAxis } from './analyzer-helpers'

const COORD_SYSTEMS: Record<string, CoordSystem> = {
  [CoordSystemsName.time]: ChartTime,
  [CoordSystemsName.aggregate]: ChartAggregate,
  [CoordSystemsName.calendar]: ChartCalendar
}

export default {
  components: {
    'oh-chart-page': defineAsyncComponent(() => import('../../components/widgets/chart/oh-chart-page.vue')),
    ItemPicker,
    EmptyStatePlaceholder
  },
  props: {
    f7router: Object,
    f7route: Object
  },
  setup() {
    const { t, mergeLocaleMessage } = useI18n({ useScope: 'local' })
    loadLocaleMessages('analyzer', mergeLocaleMessage)

    const userStore = useUserStore()
    const componentsStore = useComponentsStore()
    return {
      t,
      f7,
      theme,
      userStore,
      componentsStore,
      ChartType,
      CoordSystemsName,
      OhChartVisualmap
    }
  },
  data() {
    return {
      showChart: false,
      invalidConfiguration: false,
      itemNames: [] as Array<string>,
      items: [] as Array<api.EnrichedItem>,
      seriesOptions: {} as Record<string, SeriesOptions>,
      coordSystems: Object.keys(COORD_SYSTEMS),
      coordSystemName: CoordSystemsName.time,
      coordSystem: COORD_SYSTEMS[CoordSystemsName.time],
      coordSettings: COORD_SYSTEMS[CoordSystemsName.time]!.initCoordSystem() as CoordSettings,
      controlsOpened: false,
      itemsPickerKey: f7.utils.id(),
      chartKey: f7.utils.id(),
      label: null as string | null
    }
  },
  computed: {
    titleDisplayText() {
      if (this.label != null) return this.label
      if (!this.items || !this.items.length) return 'Analyze'
      const firstItem = this.items[0]
      if (!firstItem) return 'Analyze'
      if (this.items.length === 1) return firstItem.label ? firstItem.label : firstItem.name
      return (firstItem.label ? firstItem.label : firstItem.name) + ' + ' + (this.items.length - 1)
    },
    context() {
      return {
        component: this.page,
        analyzer: true
      }
    },
    page(): Partial<api.RootUiComponent> | undefined {
      const coordSystem = this.coordSystem
      if (!coordSystem) {
        return undefined
      }

      const chartPage = coordSystem.getChartPage(this.coordSettings, this.seriesOptions, this.items)
      chartPage.config!.label = this.label
      return chartPage
    },
    dimensions() {
      return 'dimensions' in this.coordSettings ? this.coordSettings.dimensions : 1
    },
    editableItems() {
      return new Set(this.items.filter((item) => item.editable != false))
    },
    ...mapStores(useUserStore)
  },
  methods: {
    close() {
      f7.sheet.close((this.$refs.controlsSheet as Sheet.Sheet).el)
    },
    openControls() {
      this.controlsOpened = true
    },
    async initChart() {
      if (this.f7route?.query.items === '') {
        this.invalidConfiguration = true
        return
      }

      this.itemNames = this.f7route?.query.items.split(',')
      await this.loadItems(this.itemNames)

      const queryConfig = validateAnalyzerConfig(this.f7route?.query)
      const itemConfig = validateAnalyzerConfig((this.items[0].metadata?.analyzer?.config as Record<string, unknown>) ?? {})
      const config = { ...itemConfig, ...queryConfig }

      this.changeCoordSystem(config.coordSystem ?? CoordSystemsName.time)
      this.changeChartType(config.chartType ?? this.coordSettings.chartType)

      if (config.orientation !== undefined && 'orientation' in this.coordSettings) {
        this.coordSettings.orientation = config.orientation
      }
      if (config.dimensions !== undefined && 'dimensions' in this.coordSettings) {
        this.coordSettings.dimensions = config.dimensions
      }
      if (config.period !== undefined && 'period' in this.coordSettings) {
        this.coordSettings.period = config.period
      }
      if (config.visualMap !== undefined && 'visualMap' in this.coordSettings) {
        this.coordSettings.visualMap = config.visualMap
      }

      this.initItemsSeries(true, queryConfig)
    },
    refreshChart(fn: () => void) {
      this.showChart = false
      if (typeof fn === 'function') fn()
      nextTick(() => {
        this.showChart = true
      })
    },
    initItemsSeries(freshInit = true, config?: AnalyzerMetadataConfig) {
      const coordSystem = this.coordSystem
      if (!coordSystem) {
        return
      }
      if (freshInit) {
        this.seriesOptions = {}
      }
      coordSystem.initAxes(this.coordSettings)
      for (const item of this.items) {
        const itemConfig = validateAnalyzerConfig((item.metadata?.analyzer?.config as Record<string, unknown>) ?? {})
        const newConfig = { ...itemConfig, ...config }

        let seriesOption = {} as Partial<SeriesOptions>
        if (freshInit) {
          Object.assign(seriesOption, {
            ...(newConfig.type !== undefined && { type: newConfig.type }),
            ...(newConfig.marker !== undefined && { marker: newConfig.marker }),
            ...(newConfig.aggregation !== undefined && { aggregation: newConfig.aggregation })
          })
        } else {
          seriesOption = this.seriesOptions[item.name] || {}
        }
        const seriesOption2 = coordSystem.initSeries(item, this.coordSettings, seriesOption)
        this.seriesOptions[item.name] = seriesOption2

        // Last item wins in setting the axis options, this is a deliberate simplification
        if (freshInit && 'valueAxisIndex' in seriesOption2) {
          const yAxis = (this.coordSettings as TimeCoordSettings | AggregateCoordSettings).valueAxesOptions[
            seriesOption2.valueAxisIndex as number
          ]
          if (yAxis) {
            if (newConfig.scale !== undefined) yAxis.scale = newConfig.scale
            if (newConfig.min !== undefined) yAxis.min = newConfig.min
            if (newConfig.max !== undefined) yAxis.max = newConfig.max
            if (newConfig.split !== undefined) yAxis.split = newConfig.split
          }
        }
      }
    },
    async loadItems(itemNames: Array<string>) {
      const promises = itemNames.map((n) =>
        api.getItemByName({ itemName: n, metadata: 'analyzer' }).then((data) => data as api.EnrichedItem)
      )
      await Promise.all(promises).then((resp) => {
        this.items = [...resp]
      })
    },
    async updateItems(itemNames: Array<string>) {
      this.itemNames = itemNames
      this.showChart = false
      await this.loadItems(itemNames)
      this.initItemsSeries(false)
      for (let optionKey in this.seriesOptions) {
        if (this.itemNames.indexOf(optionKey) < 0) {
          delete this.seriesOptions[optionKey]
        }
      }

      nextTick(() => {
        this.showChart = true
      })
    },
    changeSeriesType(options: SeriesOptions, type: SeriesType) {
      if (options.type === type) return // no change
      this.refreshChart(() => {
        options.type = type
        this.initItemsSeries(false)
      })
    },
    changeChartType(type: ChartType) {
      this.refreshChart(() => {
        this.coordSettings.chartType = type
        if (type === '') {
          this.changeCoordSystem(CoordSystemsName.time)
        }
      })
    },
    changeCoordSystem(coordSystem: CoordSystemsName) {
      const newCoordSystem = COORD_SYSTEMS[coordSystem]
      if (!newCoordSystem) {
        this.invalidConfiguration = true
        return
      }

      this.refreshChart(() => {
        this.coordSystemName = coordSystem
        this.coordSystem = newCoordSystem
        const device = getDevice()
        this.coordSettings = this.coordSystem.initCoordSystem({
          ...this.coordSettings,
          orientation: device.desktop || device.ipad ? Orient.horizontal : Orient.vertical
        } as CoordSettings) as CoordSettings
        this.initItemsSeries(true)
      })
    },
    changeAggregateDimensions(dimensions: number) {
      if (!('dimensions' in this.coordSettings)) {
        return
      }
      this.refreshChart(() => {
        ;(this.coordSettings as any).dimensions = dimensions
        this.initItemsSeries(false)
      })
    },
    toggleOrientation() {
      if ('orientation' in this.coordSettings) {
        this.coordSettings.orientation = this.coordSettings.orientation === Orient.horizontal ? Orient.vertical : Orient.horizontal
      }
    },
    changeVisualMapPalette(palette: OhChartVisualmap.PresetPalette) {
      this.refreshChart(() => {
        if ('visualMap' in this.coordSettings) {
          this.coordSettings.visualMap.palette = palette
        }
      })
    },
    changeVisualMapType(type: OhChartVisualmap.Type) {
      this.refreshChart(() => {
        if ('visualMap' in this.coordSettings) {
          this.coordSettings.visualMap.type = type
        }
      })
    },
    chooseMarkers(seriesOptions: TimeSeriesOptions | AggregateSeriesOptions) {
      const actions = Object.values(Marker).map((m) => {
        return {
          text: m,
          color: 'theme-alt',
          onClick: () => {
            seriesOptions.marker = m
          }
        }
      })
      f7.actions
        .create({
          buttons: [
            [{ label: true, text: this.t('analyzer.dialogs.header.markers') }, ...actions],
            [{ color: 'red', text: this.t('dialogs.cancel'), close: true }]
          ]
        })
        .open()
    },
    chooseAggregation(seriesOptions: AggregateSeriesOptions | CalendarSeriesOptions) {
      const actions = Object.values(AggregationFunction).map((a) => {
        return {
          text: this.t('analyzer.aggregations.' + a),
          color: 'theme-alt',
          onClick: () => {
            seriesOptions.aggregation = a
          }
        }
      })
      f7.actions
        .create({
          buttons: [
            [{ label: true, text: this.t('analyzer.dialogs.header.aggregation') }, ...actions],
            [{ color: 'red', text: this.t('dialogs.cancel'), close: true }]
          ]
        })
        .open()
    },
    chooseAxisSplit(axis: ValueAxisOptions) {
      const actions = Object.values(ValueAxisSplitOptions).map((value) => {
        return {
          text: value,
          color: 'theme-alt',
          onClick: () => {
            axis.split = value as ValueAxisSplitOptions
          }
        }
      })
      f7.actions
        .create({
          buttons: [
            [{ label: true, text: this.t('analyzer.dialogs.header.split') }, ...actions],
            [{ color: 'red', text: 'Cancel', close: true }]
          ]
        })
        .open()
    },
    savePage() {
      if (!this.userStore.isAdmin()) return // shouldn't get here if not an admin

      const self = this

      const pageId = 'page_' + f7.utils.id()
      f7.dialog
        .create({
          title: this.t('analyzer.dialogs.save.title'),
          text: this.t('analyzer.dialogs.save.message'),
          content: `
          <div class="dialog-input-field input">
            <div class="dialog-input-label" style="padding-bottom: 8px">Page ID</div>
            <input type="text" placeholder="${pageId}" id="page-id" class="dialog-input">
          </div>
          <div class="dialog-input-field input">
            <div class="dialog-input-label" style="padding-bottom: 8px">Label</div>
            <input type="text" placeholder="${this.titleDisplayText}" id="page-label" class="dialog-input">
          </div>
        `,
          buttons: [
            { text: this.t('dialogs.cancel'), color: 'gray', close: true },
            {
              text: this.t('dialogs.save'),
              color: 'red',
              close: true,
              onClick: () => {
                const uid = (document.getElementById('page-id') as HTMLInputElement).value || pageId
                const label = (document.getElementById('page-label') as HTMLInputElement).value || this.titleDisplayText
                if (!uid.match(/^[A-Za-z0-9_]+$/)) {
                  f7.dialog.alert(this.t('analyzer.dialogs.save.invalid'))
                  return
                }
                if (this.componentsStore.page(uid)) {
                  f7.dialog.confirm(
                    this.t('analyzer.dialogs.save.replace.message', { uid }),
                    this.t('analyzer.dialogs.save.replace.title'),
                    () => {
                      self.doSavePage(uid, label, true)
                    }
                  )
                  return
                }

                this.doSavePage(uid, label, false)
              }
            }
          ],
          destroyOnClose: true
        })
        .open()
    },
    doSavePage(uid: string, label: string, overwrite: boolean = false) {
      this.label = label
      let chartPage = Object.assign({ uid }, this.page)

      const promise = !overwrite
        ? api.addUiComponentToNamespace({ namespace: 'ui:page', rootUiComponent: chartPage as api.RootUiComponent })
        : api.updateUiComponentInNamespace({ namespace: 'ui:page', componentUID: uid, rootUiComponent: chartPage as api.RootUiComponent })
      promise.then((data) => {
        if (overwrite) {
          showToast(this.t('analyzer.page.updated'))
        } else {
          showToast(this.t('analyzer.page.created'))
        }
        f7.emit('sidebarRefresh' as Framework7Events, null)
      })
    },
    saveItemSettings() {
      const settings = this.coordSettings
      const chartConfig: AnalyzerMetadataConfig = {
        coordSystem: this.coordSystemName,
        chartType: settings.chartType,
        ...('orientation' in settings && settings.orientation !== undefined ? { orientation: settings.orientation } : {}),
        ...('dimensions' in settings && settings.dimensions !== undefined ? { dimensions: settings.dimensions } : {}),
        ...('period' in settings && settings.period !== undefined ? { period: settings.period } : {}),
        ...('visualMap' in settings && settings.visualMap !== undefined ? { visualMap: settings.visualMap } : {})
      }

      const promiseArray: Promise<any>[] = []
      for (const item of this.items) {
        if (item.editable === false) {
          continue
        }
        const seriesOption: SeriesOptions = this.seriesOptions[item.name] || {}

        const yAxisIndex =
          'valueAxisIndex' in seriesOption && typeof seriesOption.valueAxisIndex === 'number' ? seriesOption.valueAxisIndex : -1
        const yAxis = yAxisIndex >= 0 ? (settings as TimeCoordSettings | AggregateCoordSettings).valueAxesOptions[yAxisIndex] : undefined

        const itemConfig: AnalyzerMetadataConfig = {
          ...chartConfig,
          ...('type' in seriesOption && seriesOption.type !== undefined ? { type: seriesOption.type } : {}),
          ...('marker' in seriesOption && isMarker(seriesOption.marker) ? { marker: seriesOption.marker } : {}),
          ...('aggregation' in seriesOption && isAggregationFunction(seriesOption.aggregation)
            ? { aggregation: seriesOption.aggregation }
            : {}),
          ...(yAxis && {
            ...('scale' in yAxis && yAxis.scale !== undefined ? { scale: yAxis.scale } : {}),
            ...('min' in yAxis && yAxis.min != null && yAxis.min !== '' ? { min: Number(yAxis.min) } : {}),
            ...('max' in yAxis && yAxis.max != null && yAxis.max !== '' ? { max: Number(yAxis.max) } : {}),
            ...('split' in yAxis && yAxis.split !== undefined ? { split: yAxis.split } : {})
          })
        }

        promiseArray.push(
          api.addMetadataToItem({
            itemName: item.name,
            namespace: 'analyzer',
            metadata: {
              editable: true,
              value: ' ',
              config: itemConfig as Record<string, any>
            }
          })
        )
      }
      Promise.all(promiseArray)
        .then(() => {
          f7.emit(
            'analyzer:itemMetadataSaved' as Framework7Events,
            this.items.filter((i) => i.editable !== false).map((i) => i.name)
          )
          showToast(this.t('analyzer.itemSettings.saved'))
        })
        .catch((error) => {
          showToast(this.t('analyzer.itemSettings.error'))
        })
    }
  },
  mounted() {
    this.initChart()
  }
}
</script>
