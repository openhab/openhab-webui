import { describe, expect, it } from 'vitest'

import type { EnrichedGroupItem } from '@/api'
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

function getChartSeries(item: EnrichedGroupItem) {
  const coordSettings = aggregateCoordSystem.initCoordSystem({ chartType: ChartType.year }) as AggregateCoordSettings
  aggregateCoordSystem.initAxes(coordSettings)
  const seriesOptions = { [item.name]: aggregateCoordSystem.initSeries(item, coordSettings, {}) }

  return aggregateCoordSystem.getChartPage(coordSettings, seriesOptions, [item]).slots?.series ?? []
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

  it('does not chart Group items with a non-numeric groupType', () => {
    expect(getChartSeries(groupItem('Switch_Group', 'Switch'))).toHaveLength(0)
  })
})
