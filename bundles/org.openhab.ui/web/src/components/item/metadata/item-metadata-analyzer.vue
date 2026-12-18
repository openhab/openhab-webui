<template>
  <config-sheet title="Analyzer Metadata" :parameters="parameters" :configuration="metadata.config" :read-only="!editable" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import ConfigSheet from '@/components/config/config-sheet.vue'
import { AggregationFunction, Orient } from '@/types/components/widgets'
import { SeriesType, Marker, CoordSystemsName, ValueAxisSplitOptions } from '@/pages/analyzer/types'

import { po, pb, pt, pd, pn } from '@/assets/definitions/widgets/helpers'

import * as api from '@/api'

const props = defineProps<{ item: api.EnrichedItem; metadata: Record<string, any> }>()

const editable = computed(() => props.metadata?.editable !== false)

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function isValueAxis(configuration: Record<string, any>) {
  return (
    configuration.coordSystem === CoordSystemsName.time ||
    (configuration.coordSystem === CoordSystemsName.aggregate && Number(configuration.dimensions) !== 2) ||
    configuration.coordSystem === undefined ||
    configuration.coordSystem === null
  )
}

const parameters = [
  po(
    'coordSystem',
    'Coordinate System',
    'Select the coordinate system for the chart',
    Object.values(CoordSystemsName).map((value) => ({ value, label: capitalize(value) }))
  ),
  po(
    'chartType',
    'Chart Type',
    'Define a fixed period for the chart, aligned at the beginning of the period, e.g. January 1st at midnight for a year chart. If not set (or set to dynamic), the length of the period will be configurable but certain combinations like aggregated series might not work',
    [
      { value: '', label: 'Dynamic period' },
      { value: 'day', label: 'Day' },
      { value: 'isoWeek', label: 'Week (always starting on Monday)' },
      { value: 'week', label: 'Week (starts according to locale)' },
      { value: 'month', label: 'Month' },
      { value: 'year', label: 'Year' },
      { value: 'twoYears', label: '2 Years' },
      { value: 'threeYears', label: '3 Years' },
      { value: 'fiveYears', label: '5 Years' }
    ]
  ),
  pt('period', 'Initial Period', 'The initial period for the chart')
    .o(
      [
        { value: 'h', label: 'h' },
        { value: '2h', label: '2h' },
        { value: '4h', label: '4h' },
        { value: '12h', label: '12h' },
        { value: 'D', label: 'D' },
        { value: '2D', label: '2D' },
        { value: '3D', label: '3D' },
        { value: 'W', label: 'W' },
        { value: '2W', label: '2W' },
        { value: 'M', label: 'M' },
        { value: '2M', label: '2M' },
        { value: '4M', label: '4M' },
        { value: '6M', label: '6M' },
        { value: 'Y', label: 'Y' },
        { value: '2Y', label: '2Y' },
        { value: '3Y', label: '3Y' },
        { value: '5Y', label: '5Y' },
        { value: '10Y', label: '10Y' }
      ],
      false
    )
    .v((value, configuration, configDescription, parameters) => {
      return (
        (configuration.coordSystem === 'time' || configuration.coordSystem === undefined || configuration.coordSystem === null) &&
        (configuration.chartType === '' || configuration.chartType === undefined || configuration.chartType === null)
      )
    }),
  po(
    'type',
    'Series Type',
    'Select the type of series for the chart',
    Object.values(SeriesType).map((value) => ({ value, label: capitalize(value) }))
  ).v((value, configuration, configDescription, parameters) => {
    return isValueAxis(configuration)
  }),
  po('aggregation', 'Aggregation Function', 'Select the aggregation method for the chart', [
    { value: AggregationFunction.average, label: 'Average' },
    { value: AggregationFunction.sum, label: 'Sum' },
    { value: AggregationFunction.min, label: 'Minimum' },
    { value: AggregationFunction.max, label: 'Maximum' },
    { value: AggregationFunction.first, label: 'First (earliest)' },
    { value: AggregationFunction.last, label: 'Last (latest)' },
    { value: AggregationFunction.diffFirst, label: 'Difference of firsts' },
    { value: AggregationFunction.diffLast, label: 'Difference of lasts' }
  ]).v((value, configuration, configDescription, parameters) => {
    return ['aggregate', 'calendar'].includes(configuration.coordSystem as string)
  }),
  pn('dimensions', 'Dimensions', 'Select the number of dimensions for the chart')
    .o([
      { value: '1', label: '1' },
      { value: '2', label: '2' }
    ])
    .v((value, configuration, configDescription, parameters) => {
      return configuration.coordSystem === CoordSystemsName.aggregate
    }),
  pb('scale', 'Scale Axis', 'Scale axis for the chart').v((value, configuration, configDescription, parameters) => {
    return isValueAxis(configuration)
  }),
  pd('min', 'Minimum', 'Set the minimum value for the chart').v((value, configuration, configDescription, parameters) => {
    return isValueAxis(configuration)
  }),
  pd('max', 'Maximum', 'Set the maximum value for the chart').v((value, configuration, configDescription, parameters) => {
    return isValueAxis(configuration)
  }),
  po(
    'split',
    'Split',
    'Select the split for the chart',
    Object.values(ValueAxisSplitOptions).map((value) => ({ value, label: capitalize(value) }))
  ).v((value, configuration, configDescription, parameters) => {
    return isValueAxis(configuration)
  }),
  po(
    'marker',
    'Marker',
    'Select the marker for the chart',
    Object.values(Marker).map((value) => ({ value, label: value }))
  ).v((value, configuration, configDescription, parameters) => {
    return isValueAxis(configuration)
  }),
  po(
    'orientation',
    'Orientation',
    'Select the orientation for the chart',
    Object.values(Orient).map((value) => ({ value, label: capitalize(value) }))
  )
]
</script>
