import {
  Marker,
  SeriesType,
  type ValueAxisOptions,
  ValueAxisSplitOptions,
  type VisualMap,
  type AnalyzerMetadataConfig,
  CoordSystemsName,
  type CoordSettings
} from './types'
import {
  OhAggregateSeries,
  OhChartVisualmap,
  OhTimeSeries,
  OhValueAxis,
  Orient,
  AggregationFunction,
  ChartType,
  type Period,
  PeriodType
} from '@/types/components/widgets'
import { Split } from '@/types/components/widgets/chart/oh-value-axis.gen.ts'

import * as api from '@/api'

function parseUnit(item: api.EnrichedItem | api.EnrichedGroupItem): string {
  let unit = item.transformedState?.split(' ')[1] ?? item.state?.split(' ')[1] ?? item.stateDescription?.pattern?.split(' ')[1]
  if (unit) unit = unit.replace(/^%%/, '%')

  return unit || ''
}

/**
 * Whether an item is charted as a numeric value series, i.e. a Number item, a Dimmer or a
 * Rollershutter, or a Group whose groupType is one of those.
 */
export function isNumericSeriesItem(item: api.EnrichedItem | api.EnrichedGroupItem): boolean {
  // Groups report their members' type as groupType, plain items use type
  const type = ('groupType' in item && item.groupType) || item.type

  return type.startsWith('Number') || type === 'Dimmer' || type === 'Rollershutter'
}

export function getYAxis(item: api.EnrichedItem | api.EnrichedGroupItem, coordSettings: CoordSettings): number {
  if (!('valueAxesOptions' in coordSettings) || !coordSettings.valueAxesOptions) {
    return -1
  }
  let unit = parseUnit(item)
  let unitAxis = coordSettings.valueAxesOptions.findIndex((a) => a.unit === unit)
  if (unitAxis >= 0) {
    return unitAxis
  } else {
    coordSettings.valueAxesOptions.push({ name: unit, unit, split: ValueAxisSplitOptions.line })
    return coordSettings.valueAxesOptions.length - 1
  }
}

export function renderVisualMap(visualMap: VisualMap): api.UiComponent[] {
  const config: OhChartVisualmap.Config = {
    show: true,
    orient: Orient.horizontal,
    calculable: true,
    bottom: '0',
    left: 'center',
    presetPalette: visualMap.palette,
    type: visualMap.type
  }

  if (visualMap.min !== null && visualMap.min !== undefined && visualMap.min !== '') {
    const minValue = typeof visualMap.min === 'string' ? parseFloat(visualMap.min) : visualMap.min
    if (!isNaN(minValue) && isFinite(minValue)) {
      config.min = minValue
    }
  }

  if (visualMap.max !== null && visualMap.max !== undefined && visualMap.max !== '') {
    const maxValue = typeof visualMap.max === 'string' ? parseFloat(visualMap.max) : visualMap.max
    if (!isNaN(maxValue) && isFinite(maxValue)) {
      config.max = maxValue
    }
  }

  return [
    {
      component: 'oh-chart-visualmap',
      config: config as Record<string, unknown>
    }
  ]
}

function getSplitLineConfig(split: ValueAxisSplitOptions): Split[] {
  const splitConfig: Split[] = []

  const showSplitLine = [
    ValueAxisSplitOptions.line,
    ValueAxisSplitOptions.line_minor,
    ValueAxisSplitOptions.line_area,
    ValueAxisSplitOptions.all
  ]
  if (split && showSplitLine.includes(split)) {
    splitConfig.push(Split.line)
  }

  const showMinorTicks = [ValueAxisSplitOptions.line_minor, ValueAxisSplitOptions.area_minor, ValueAxisSplitOptions.all]
  if (split && showMinorTicks.includes(split)) {
    splitConfig.push(Split.minor)
  }

  const showSplitArea = [
    ValueAxisSplitOptions.area,
    ValueAxisSplitOptions.line_area,
    ValueAxisSplitOptions.area_minor,
    ValueAxisSplitOptions.all
  ]
  if (split && showSplitArea.includes(split)) {
    splitConfig.push(Split.area)
  }

  return splitConfig
}

export function renderValueAxis(options: ValueAxisOptions): api.UiComponent {
  const config: OhValueAxis.Config = {
    gridIndex: 0,
    name: options.name || options.unit,
    scale: options.scale
  }

  if (options.min !== undefined) {
    const minValue = typeof options.min === 'string' ? parseFloat(options.min) : options.min
    if (!isNaN(minValue) && isFinite(minValue)) {
      config.min = minValue
    }
  }

  if (options.max !== undefined) {
    const maxValue = typeof options.max === 'string' ? parseFloat(options.max) : options.max
    if (!isNaN(maxValue) && isFinite(maxValue)) {
      config.max = maxValue
    }
  }

  if (options.split) {
    config.split = getSplitLineConfig(options.split)
  }

  return {
    component: 'oh-value-axis',
    config: {
      ...config
    }
  }
}

export function toPrimitiveMarkers(marker: Marker | undefined): Array<OhTimeSeries.Markers | OhAggregateSeries.Markers> {
  const markers: Array<OhTimeSeries.Markers | OhAggregateSeries.Markers> = []

  if (!marker || marker === Marker.none) return markers

  switch (marker) {
    case Marker.all:
      markers.push(OhTimeSeries.Markers.min, OhTimeSeries.Markers.max, OhTimeSeries.Markers.avg)
      break
    case Marker.min_max:
      markers.push(OhTimeSeries.Markers.min, OhTimeSeries.Markers.max)
      break
    case Marker.avg:
      markers.push(OhTimeSeries.Markers.avg)
      break
    case Marker.min:
      markers.push(OhTimeSeries.Markers.min)
      break
    case Marker.max:
      markers.push(OhTimeSeries.Markers.max)
      break
  }

  return markers
}

export function isChartType(value: unknown): value is ChartType {
  return value !== undefined && Object.values(ChartType).includes(value as ChartType)
}

export function isCoordSystem(name: unknown): name is CoordSystemsName {
  return name !== undefined && Object.values(CoordSystemsName).includes(name as CoordSystemsName)
}

export function isSeriesType(value: unknown): value is SeriesType {
  return value !== undefined && Object.values(SeriesType).includes(value as SeriesType)
}

export function isAggregationFunction(value: unknown): value is AggregationFunction {
  return value !== undefined && Object.values(AggregationFunction).includes(value as AggregationFunction)
}

export function isOrientation(value: unknown): value is Orient {
  return value !== undefined && Object.values(Orient).includes(value as Orient)
}

export function isPeriod(input: unknown): input is Period {
  if (typeof input !== 'string') return false
  const match = input.match(/^([\d]*)([smhdDwWMQyY])$/)
  return match !== null
}

export function isMarker(value: unknown): value is Marker {
  return value !== undefined && Object.values(Marker).includes(value as Marker)
}

export function isVisualMap(value: unknown): value is VisualMap {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const { palette, min, max, type } = value as Partial<VisualMap>
  return (
    (palette === undefined || Object.values(OhChartVisualmap.PresetPalette).includes(palette)) &&
    (min == null || min === '' || ((typeof min === 'number' || typeof min === 'string') && Number.isFinite(Number(min)))) &&
    (max == null || max === '' || ((typeof max === 'number' || typeof max === 'string') && Number.isFinite(Number(max)))) &&
    (type === undefined || Object.values(OhChartVisualmap.Type).includes(type))
  )
}

export function isSplit(value: unknown): value is ValueAxisSplitOptions {
  return value !== undefined && Object.values(ValueAxisSplitOptions).includes(value as ValueAxisSplitOptions)
}

export function validateAnalyzerConfig(config?: Record<string, unknown>): AnalyzerMetadataConfig {
  const _config: AnalyzerMetadataConfig = {}
  if (config) {
    if (isChartType(config.chartType)) _config.chartType = config.chartType
    if (isCoordSystem(config.coordSystem)) _config.coordSystem = config.coordSystem
    if (isSeriesType(config.type)) _config.type = config.type
    if (config.scale === true) _config.scale = true
    if (isOrientation(config.orientation)) _config.orientation = config.orientation
    if (Number(config.dimensions) === 1 || Number(config.dimensions) === 2) _config.dimensions = Number(config.dimensions)
    if (isPeriod(config.period)) _config.period = config.period
    if (isAggregationFunction(config.aggregation)) _config.aggregation = config.aggregation
    if (isMarker(config.marker)) _config.marker = config.marker
    if (isVisualMap(config.visualMap)) _config.visualMap = config.visualMap
    if (config.min != null && config.min !== '') _config.min = Number(config.min)
    if (config.max != null && config.max !== '') _config.max = Number(config.max)
    if (isSplit(config.split)) _config.split = config.split
  }
  return _config
}
