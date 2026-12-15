import { pi, pt, po, pn } from '../helpers.ts'

export default () => [
  pi('trendItem', 'Trend Line Item', 'Item to show as a trend line in the background'),
  pn('trendStrokeWidth', 'Trend Stroke Width', 'Thickness of the trend line').a(),
  pt('trendWidth', 'Trend Line Width', 'Width of the trend line (leave blank to set automatically)').a(),
  pt(
    'trendGradient',
    'Trend Line Gradient',
    'Colors of the trend line (see <a target="_blank" class="external text-color-theme-alt" href="https://github.com/QingWei-Li/vue-trend#props">vue-trend</a>)'
  ).a(),
  po('trendGradientDirection', 'Trend Line Gradient Direction', 'Direction of the trend line gradient (default: top)', [
    { value: 'top', label: 'top' },
    { value: 'bottom', label: 'bottom' },
    { value: 'left', label: 'left' },
    { value: 'right', label: 'right' },
    { value: 'top-right', label: 'top-right' },
    { value: 'down-left', label: 'down-left' },
    { value: 'top-left', label: 'top-left' },
    { value: 'down-right', label: 'down-right' }
  ]).a(),
  pn(
    'trendSampling',
    'Trend Line Sampling',
    'Amount of minutes between each point of the trendline (default: 60). Affected by persistence strategies different from "every minute"'
  ).a(),
  po('trendType', 'Trend Chart Type', 'Type of the trend chart', [
    { value: 'line', label: 'line' },
    { value: 'bar', label: 'bar' }
  ])
    .a()
    .d('line'),
  pt('trendDuration', 'Trend Duration', 'Duration of the trend (1D, 1W, 1M, etc., deafult 1D)').a(),
  pt('trendBucketSize', 'Trend Bucket Size (1h, 1D, 1W, etc., default 1h)', 'Size of each bucket for the trend line').a(),
  pt('trendAggregation', 'Trend Aggregation', 'Aggregation function to apply to the trend data').o('aggregationFunction').a(),
  pt('style', 'CSS styles', 'CSS Styles to apply to element').v(() => false)
]
