import { Marker, type ValueAxisOptions, ValueAxisSplitOptions, type VisualMap } from './types'
import type { AggregateCoordSettings } from './chart-aggregate'
import type { TimeCoordSettings } from './chart-time'
import { OhAggregateSeries, OhChartVisualmap, OhTimeSeries, OhValueAxis, Orient } from '@/types/components/widgets'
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

export function getYAxis(
  item: api.EnrichedItem | api.EnrichedGroupItem,
  coordSettings: TimeCoordSettings | AggregateCoordSettings
): number {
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

  if (options.min !== undefined && options.min !== '') {
    const minValue = typeof options.min === 'string' ? parseFloat(options.min) : options.min
    if (!isNaN(minValue) && isFinite(minValue)) {
      config.min = minValue
    }
  }

  if (options.max !== undefined && options.max !== '') {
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
