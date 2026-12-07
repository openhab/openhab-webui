import { getYAxis, renderValueAxis, renderVisualMap, toPrimitiveMarkers } from './analyzer-helpers.ts'

import {
  OhAggregateSeries,
  OhCategoryAxis,
  OhChartPage,
  OhValueAxis,
  ChartType,
  Orient,
  OhChartTooltip,
  OhChartLegend,
  OhChartVisualmap
} from '@/types/components/widgets'

import {
  Marker,
  type CoordSystem,
  type SeriesOptions,
  type CoordSettings,
  SeriesType,
  type ValueAxisOptions,
  type VisualMap,
  type CoordSettingsBase
} from './types.js'
import * as api from '@/api'

const DIMENSION_MAP: Partial<Record<ChartType, [OhAggregateSeries.Dimension, OhCategoryAxis.CategoryType, OhAggregateSeries.Dimension]>> = {
  // dimension1, category2, dimension2
  [ChartType.day]: [OhAggregateSeries.Dimension.hour, OhCategoryAxis.CategoryType.hour, OhAggregateSeries.Dimension.minute],
  [ChartType.week]: [OhAggregateSeries.Dimension.weekday, OhCategoryAxis.CategoryType.day, OhAggregateSeries.Dimension.hour],
  [ChartType.isoWeek]: [OhAggregateSeries.Dimension.isoWeekday, OhCategoryAxis.CategoryType.day, OhAggregateSeries.Dimension.hour],
  [ChartType.month]: [OhAggregateSeries.Dimension.date, OhCategoryAxis.CategoryType.day, OhAggregateSeries.Dimension.hour],
  [ChartType.year]: [OhAggregateSeries.Dimension.month, OhCategoryAxis.CategoryType.month, OhAggregateSeries.Dimension.date]
}

export interface AggregateCoordSettings extends CoordSettingsBase {
  orientation: Orient
  dimensions: number
  valueAxesOptions: Array<ValueAxisOptions>
  visualMap: VisualMap
  auxColumn: string
}

export interface AggregateSeriesOptions extends SeriesOptions {
  valueAxisIndex: number
  aggregation?: OhAggregateSeries.AggregationFunction
  marker?: Marker
  showAxesOptions?: boolean
}

const aggregateCoordSystem: CoordSystem = {
  initCoordSystem(coordSettings?: Partial<AggregateCoordSettings>): AggregateCoordSettings {
    const typeOptions: ChartType[] = [ChartType.day, ChartType.isoWeek, ChartType.week, ChartType.month, ChartType.year]
    return {
      dimensions: coordSettings && coordSettings.dimensions ? coordSettings.dimensions : 1,
      valueAxesOptions: [],
      typeOptions,
      chartType:
        coordSettings && coordSettings.chartType && typeOptions.includes(coordSettings.chartType) ? coordSettings.chartType : ChartType.day,
      orientation: coordSettings && coordSettings.orientation ? coordSettings.orientation : Orient.horizontal,
      auxColumn: 'aggregation',
      visualMap: {
        palette: OhChartVisualmap.PresetPalette.yellowred,
        min: null,
        max: null,
        type: OhChartVisualmap.Type.continuous
      }
    }
  },
  initAxes(coordSettings: Partial<AggregateCoordSettings>): void {
    coordSettings.valueAxesOptions = []
  },
  initSeries(
    item: api.EnrichedItem | api.EnrichedGroupItem,
    coordSettings: CoordSettings,
    seriesOptions: Partial<AggregateSeriesOptions>
  ): AggregateSeriesOptions {
    const aggregateCoordSettings = coordSettings as AggregateCoordSettings

    const options: AggregateSeriesOptions = {
      name: item.label || item.name,
      type: SeriesType.none,
      typeOptions: [],
      valueAxisIndex: 0
    }

    if (
      item.type.startsWith('Number') ||
      item.type === 'Dimmer' ||
      ('groupType' in item && (item.groupType?.startsWith('Number') || item.groupType === 'Dimmer'))
    ) {
      options.aggregation = seriesOptions.aggregation || OhAggregateSeries.AggregationFunction.average

      if (aggregateCoordSettings.dimensions === 2) {
        options.typeOptions = [SeriesType.heatmap]
        options.type = SeriesType.heatmap
      } else {
        options.typeOptions = [SeriesType.bar, SeriesType.line, SeriesType.area]
        options.marker = Marker.none
        options.type = seriesOptions.type && options.typeOptions.includes(seriesOptions.type) ? seriesOptions.type : SeriesType.bar
        options.showAxesOptions = true
        options.valueAxisIndex = getYAxis(item, aggregateCoordSettings)
      }
    }

    return options
  },
  getChartPage(
    coordSettings: CoordSettings,
    allSeriesOptions: Record<string, SeriesOptions>,
    items: (api.EnrichedItem | api.EnrichedGroupItem)[]
  ): api.RootUiComponent {
    const aggregateCoordSettings = coordSettings as AggregateCoordSettings

    const slots: Record<string, Array<api.UiComponent>> = {
      xAxis: [],
      yAxis: [],
      series: [],
      grid: [],
      tooltip: [],
      legend: [],
      visualMap: []
    }

    let page: Partial<api.RootUiComponent> = {
      component: 'oh-chart-page',
      config: {
        chartType: coordSettings.chartType
      } satisfies OhChartPage.Config,
      slots
    }

    slots.grid = [{ component: 'oh-chart-grid', config: {} }]

    const categoryType =
      aggregateCoordSettings.chartType === ChartType.isoWeek
        ? OhCategoryAxis.CategoryType.week
        : (aggregateCoordSettings.chartType as unknown as OhCategoryAxis.CategoryType)

    const axis1 = [
      {
        component: 'oh-category-axis',
        config: {
          gridIndex: 0,
          categoryType: categoryType,
          monthFormat: OhCategoryAxis.MonthFormat.short,
          weekdayFormat: OhCategoryAxis.WeekdayFormat.short
        } satisfies OhCategoryAxis.Config
      }
    ]

    const dims = DIMENSION_MAP[aggregateCoordSettings.chartType] ?? [
      OhAggregateSeries.Dimension.hour,
      OhCategoryAxis.CategoryType.hour,
      OhAggregateSeries.Dimension.minute
    ]
    const dimension1 = dims[0]

    let axis2: api.UiComponent[]
    let dimension2: OhAggregateSeries.Dimension | undefined
    if (aggregateCoordSettings.dimensions === 2) {
      const category2 = dims[1]
      dimension2 = dims[2]
      axis2 = [
        {
          component: 'oh-category-axis',
          config: {
            gridIndex: 0,
            categoryType: category2,
            monthFormat: OhCategoryAxis.MonthFormat.short,
            weekdayFormat: OhCategoryAxis.WeekdayFormat.short
          } satisfies OhCategoryAxis.Config
        }
      ]
    } else {
      if (aggregateCoordSettings.valueAxesOptions.length === 0) {
        axis2 = [
          {
            component: 'oh-value-axis',
            config: {
              gridIndex: 0
            } satisfies OhValueAxis.Config
          }
        ]
      } else {
        axis2 = aggregateCoordSettings.valueAxesOptions.map((a) => renderValueAxis(a))
      }
    }

    if (aggregateCoordSettings.orientation === Orient.vertical) {
      slots.xAxis = axis2
      slots.yAxis = axis1
    } else {
      slots.xAxis = axis1
      slots.yAxis = axis2
    }

    slots.series = items
      .filter(
        (item) =>
          item.type.startsWith('Number') ||
          item.type === 'Dimmer' ||
          item.type === 'Rollershutter' ||
          ('groupType' in item && (item.groupType?.startsWith('Number') || item.groupType === 'Dimmer'))
      )
      .map((item) => {
        const seriesOptions = allSeriesOptions[item.name] as AggregateSeriesOptions

        return {
          component: 'oh-aggregate-series',
          config: {
            name: seriesOptions.name,
            item: item.name,
            xAxisIndex: aggregateCoordSettings.orientation === Orient.vertical && !dimension2 ? seriesOptions.valueAxisIndex : 0,
            yAxisIndex: aggregateCoordSettings.orientation !== Orient.vertical && !dimension2 ? seriesOptions.valueAxisIndex : 0,
            type: dimension2
              ? OhAggregateSeries.Type.heatmap
              : seriesOptions.type === SeriesType.bar
                ? OhAggregateSeries.Type.bar
                : OhAggregateSeries.Type.line,
            dimension1,
            dimension2,
            transpose: aggregateCoordSettings.orientation === Orient.vertical ? true : undefined,
            areaStyle: seriesOptions.type === SeriesType.area ? { opacity: 0.2 } : undefined,
            aggregationFunction: seriesOptions.aggregation,
            markers: toPrimitiveMarkers(seriesOptions.marker) as OhAggregateSeries.Markers[]
          } satisfies OhAggregateSeries.Config & Record<string, unknown>
        }
      })

    if (dimension2) {
      slots.visualMap = renderVisualMap(aggregateCoordSettings.visualMap)
    }

    slots.tooltip = [
      {
        component: 'oh-chart-tooltip',
        config: {
          confine: true
          // smartFormatter: true
        } satisfies OhChartTooltip.Config
      }
    ]

    if (!dimension2) {
      slots.legend = [
        {
          component: 'oh-chart-legend',
          config: {
            bottom: '3',
            type: 'scroll'
          } satisfies OhChartLegend.Config & Record<string, unknown>
        }
      ]
    }

    return page as api.RootUiComponent
  }
}

export default aggregateCoordSystem
