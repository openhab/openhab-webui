import { describe, expect, it } from 'vitest'

import type { EnrichedGroupItem, EnrichedItem } from '@/api'
import { ChartType, OhAggregateSeries } from '@/types/components/widgets'

import aggregateCoordSystem, { type AggregateCoordSettings } from './chart-aggregate'

function groupItem(name: string, groupType: string): EnrichedGroupItem {
  return {
    type: 'Group',
    name,
    label: name,
    state: '1.500 kWh',
    editable: true,
    groupType
  }
}

function item(name: string, type: string, state = '42'): EnrichedItem {
  return {
    type,
    name,
    label: name,
    state,
    editable: true
  }
}

function getChartSeries(chartItem: EnrichedItem | EnrichedGroupItem) {
  const coordSettings = aggregateCoordSystem.initCoordSystem({ chartType: ChartType.year }) as AggregateCoordSettings
  aggregateCoordSystem.initAxes(coordSettings)
  const seriesOptions = { [chartItem.name]: aggregateCoordSystem.initSeries(chartItem, coordSettings, {}) }

  return aggregateCoordSystem.getChartPage(coordSettings, seriesOptions, [chartItem]).slots?.series ?? []
}

describe('Aggregate coordinate system', () => {
  it('charts Group items with a numeric groupType', () => {
    const series = getChartSeries(groupItem('Power_Grid_Energy', 'Number:Energy'))

    expect(series).toHaveLength(1)
    expect(series[0].config).toMatchObject({
      item: 'Power_Grid_Energy',
      dimension1: OhAggregateSeries.Dimension.month,
      aggregationFunction: OhAggregateSeries.AggregationFunction.average
    })
  })

  it('charts plain Rollershutter items as numeric series', () => {
    const series = getChartSeries(item('Blinds', 'Rollershutter'))

    expect(series).toHaveLength(1)
    expect(series[0].config).toMatchObject({
      item: 'Blinds',
      dimension1: OhAggregateSeries.Dimension.month,
      aggregationFunction: OhAggregateSeries.AggregationFunction.average
    })
  })

  it('charts Group items with a Rollershutter groupType', () => {
    const series = getChartSeries(groupItem('Blinds_Group', 'Rollershutter'))

    expect(series).toHaveLength(1)
    expect(series[0].config).toMatchObject({
      item: 'Blinds_Group',
      aggregationFunction: OhAggregateSeries.AggregationFunction.average
    })
  })

  it('does not chart Group items with a non-numeric groupType', () => {
    expect(getChartSeries(groupItem('Switch_Group', 'Switch'))).toHaveLength(0)
  })
})
