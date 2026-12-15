<template>
  <div ref="chartContainer" :style="{ ...containerStyle, display: hasValues ? 'block' : 'none' }" class="trend" />
</template>

<style scoped lang="stylus">
div.trend
  width 100%
  height 100%
  min-width 0
  min-height 0
  line-height 0
</style>

<script setup lang="ts">
import { computedAsync, useResizeObserver } from '@vueuse/core'
import { computed, watch, onBeforeUnmount, nextTick, useTemplateRef, watchEffect } from 'vue'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import type { WidgetContext } from '../types'
import { useWidgetContext } from '@/components/widgets/useWidgetContext'
import { OhTrendDefinition } from '@/assets/definitions/widgets/system'
import { OhTrend as OhTrendType, ChartType, type Period, AggregationFunction } from '@/types/components/widgets'
import { addOrSubtractPeriod } from '@/components/widgets/chart/util/time'
import {
  bucketize,
  aggregate,
  type BucketPeriod,
  isAggregationFunction,
  isValidBucketPeriod,
  isValidBucketSize
} from '@/components/widgets/chart/util/aggregator-helpers'
import dayjs from 'dayjs'
import * as api from '@/api'

defineOptions({ widget: OhTrendDefinition })

const DIRECTION_COORDS: Record<string, [number, number, number, number]> = {
  top: [0, 0, 0, 1],
  down: [0, 1, 0, 0],
  left: [0, 0, 1, 0],
  right: [1, 0, 0, 0],
  'top-right': [1, 0, 0, 1],
  'down-left': [0, 1, 1, 0],
  'top-left': [0, 0, 1, 1],
  'down-right': [1, 1, 0, 0]
}

const props = defineProps<{
  context: WidgetContext
  width?: number | string
}>()

OhTrendType.isConfig.validationFn = (config) => {
  const bucketSize = config.trendBucketSize ?? '1h'
  const duration = config.trendDuration ?? '1D'

  return (
    (config.aggregationFunction === undefined || isAggregationFunction(config.aggregationFunction)) &&
    (config.trendBucketSize === undefined || isValidBucketPeriod(config.trendBucketSize)) &&
    (config.trendDuration === undefined || isValidBucketPeriod(config.trendDuration)) &&
    (config.trendType === undefined || config.trendType === 'line' || config.trendType === 'bar') &&
    isValidBucketSize(bucketSize as BucketPeriod, duration as BucketPeriod) &&
    (config.trendStrokeWidth === undefined || (typeof config.trendStrokeWidth === 'number' && config.trendStrokeWidth > 0))
  )
}

const { config } = useWidgetContext(
  computed(() => props.context),
  OhTrendType.isConfig
)

const chartContainer = useTemplateRef('chartContainer')
let chartInstance: uPlot | null = null

const containerStyle = computed(() => {
  const width = props.width ?? config.value.trendWidth
  return {
    ...(width !== undefined && { width }),
    ...config.value.style
  }
})

useResizeObserver(chartContainer, (entries) => {
  if (!chartInstance || !entries.length) return
  const { width, height } = entries[0].contentRect
  if (width > 0 && height > 0) {
    chartInstance.setSize({
      width: Math.floor(width),
      height: Math.floor(height)
    })
  }
})

const values = computedAsync(() => getTrendData(), [])

const hasValues = computed(() => values.value && values.value.length > 0)

function formatData(yVals: number[]): uPlot.AlignedData {
  return [yVals.map((_, index) => index), yVals]
}

function createGradientStroke(u: uPlot) {
  const trendGradientDirection = config.value.trendGradientDirection as string
  const [x0, y0, x1, y1] = DIRECTION_COORDS[trendGradientDirection] ?? DIRECTION_COORDS.top
  const colors =
    Array.isArray(config.value.trendGradient) && config.value.trendGradient.length > 0 ? config.value.trendGradient : ['#2196f3', '#5ac8fa']

  if (colors.length === 1) return colors[0]

  const { left, top, width, height } = u.bbox
  const grad = u.ctx.createLinearGradient(left + x0 * width, top + y0 * height, left + x1 * width, top + y1 * height)

  colors.forEach((color, index) => {
    grad.addColorStop(index / (colors.length - 1), color)
  })

  return grad
}

function destroyChart() {
  if (chartInstance) {
    chartInstance.destroy()
    chartInstance = null
  }
}

function getContainerDimensions(el: HTMLElement) {
  const parent = el.parentElement
  const width = el.clientWidth || parent?.clientWidth || 100
  const height = el.clientHeight || parent?.clientHeight || 50
  return { width, height }
}

function initChart() {
  if (!chartContainer.value?.offsetParent || !values.value?.length) return

  destroyChart()

  const { width: initialWidth, height: initialHeight } = getContainerDimensions(chartContainer.value)

  const opts: uPlot.Options = {
    width: initialWidth,
    height: initialHeight,
    padding: [0, 0, 0, 0],
    pxAlign: false,
    cursor: { show: false },
    legend: { show: false },
    scales: {
      x: { time: false, range: config.value.trendType === 'bar' ? [-0.5, values.value.length - 0.5] : undefined },
      y: { auto: true }
    },
    axes: [{ show: false }, { show: false }],
    series: [
      {},
      {
        width: Number(config.value.trendStrokeWidth ?? 3),
        stroke: createGradientStroke,
        fill: config.value.trendType === 'bar' ? createGradientStroke : undefined,
        paths:
          config.value.trendType === 'bar' && uPlot.paths.bars
            ? uPlot.paths.bars({ size: [0.6, 100] })
            : uPlot.paths.spline
              ? uPlot.paths.spline()
              : undefined,
        points: { show: false }
      }
    ]
  }

  chartInstance = new uPlot(opts, formatData(values.value), chartContainer.value)
}

watchEffect(() => {
  if (chartContainer.value) {
    initChart()
  }
})

watch(values, async (newValues) => {
  if (!newValues || newValues.length === 0) {
    destroyChart()
    return
  }

  await nextTick()
  if (!chartInstance) {
    initChart()
  } else {
    chartInstance.setData(formatData(newValues))
  }
})

onBeforeUnmount(() => {
  destroyChart()
})

async function getTrendData(): Promise<number[]> {
  console.log(`oh-chartsnippet: fetching trend data for item "${config.value.trendItem}"`)
  if (!config.value.trendItem) return []

  const duration: Period = (config.value.trendDuration as Period) ?? '1D'
  const starttime = addOrSubtractPeriod(ChartType.dynamic, duration, dayjs(), -1)
  const bucketSize: BucketPeriod =
    (config.value.trendBucketSize as BucketPeriod) ??
    (config.value.trendSampling ? ((config.value.trendSampling + 'm') as BucketPeriod) : '60m')

  const resp = await api
    .getItemDataFromPersistenceService({ itemName: config.value.trendItem, starttime: starttime.toISOString() })
    .catch(() => {
      console.warn(`oh-chartsnippet: error fetching trend data for item "${config.value.trendItem}"`)
      return null
    })

  if (!resp || Array.isArray(resp) || !resp.data || !resp.data.length) return []

  const buckets = bucketize(resp.data, bucketSize)
  const aggregationFunction = config.value.trendAggregation ?? AggregationFunction.last
  const results = buckets.map((bucket, idx) => aggregate(aggregationFunction, bucket, idx, buckets)).filter((val) => !Number.isNaN(val))
  console.debug(`oh-chartsnippet: trend data for item "${config.value.trendItem}"`, { buckets, results })
  return results
}
</script>
