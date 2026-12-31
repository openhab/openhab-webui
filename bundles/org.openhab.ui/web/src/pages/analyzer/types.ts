import { ChartType, OhChartVisualmap, AggregationFunction, Orient, type Period } from '@/types/components/widgets'
import type { TimeCoordSettings } from './chart-time'
import type { AggregateCoordSettings } from './chart-aggregate'
import type { CalendarCoordSettings } from './chart-calendar'

import * as api from '@/api'

export interface CoordSettingsBase {
  chartType: ChartType
  typeOptions: Array<ChartType>
}

export interface CoordSystem {
  initCoordSystem: (settings?: CoordSettingsBase) => CoordSettings
  initAxes: (settings: CoordSettingsBase) => void
  initSeries: (
    item: api.EnrichedItem | api.EnrichedGroupItem,
    coordSettings: CoordSettings,
    seriesOptions: Partial<SeriesOptions>
  ) => SeriesOptions
  getChartPage: (
    coordSettings: CoordSettings,
    allSeriesOptions: Record<string, SeriesOptions>,
    items: (api.EnrichedItem | api.EnrichedGroupItem)[]
  ) => Partial<api.RootUiComponent>
}

export type CoordSettings = TimeCoordSettings | AggregateCoordSettings | CalendarCoordSettings

export enum CoordSystemsName {
  time = 'time',
  aggregate = 'aggregate',
  calendar = 'calendar'
}

export enum SeriesType {
  line = 'line',
  bar = 'bar',
  area = 'area',
  state = 'state',
  heatmap = 'heatmap'
}

export interface SeriesOptions {
  name: string
  type: SeriesType
  typeOptions: Array<SeriesType>
}

export interface ValueAxisOptions {
  name: string
  unit: string
  split?: ValueAxisSplitOptions
  min?: number | string
  max?: number | string
  scale?: boolean
}

export enum ValueAxisSplitOptions {
  none = 'none',
  line = 'line',
  area = 'area',
  line_area = 'line+area',
  line_minor = 'line+minor',
  area_minor = 'area+minor',
  all = 'all'
}

export interface VisualMap {
  palette: OhChartVisualmap.PresetPalette
  min: number | string | null
  max: number | string | null
  type: OhChartVisualmap.Type
}

export enum Marker {
  none = 'none',
  avg = 'avg',
  min = 'min',
  max = 'max',
  min_max = 'min-max',
  all = 'all'
}

export type AnalyzerMetadataConfig = {
  chartType?: ChartType
  coordSystem?: CoordSystemsName
  aggregation?: AggregationFunction
  type?: SeriesType
  scale?: boolean
  marker?: Marker
  orientation?: Orient
  dimensions?: number
  period?: Period
  visualMap?: VisualMap
  min?: number
  max?: number
  split?: ValueAxisSplitOptions
}
