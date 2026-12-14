// note: this file is generated and should not be edited by hand

import { guardConfig, guardComponent, type ConfigGuardFn } from '@/types/widget-ts-template'
import {
  TrendGradientDirection,
  TrendType,
  AggregationFunction
} from '../common.gen.ts'


export interface Config {
  trendItem?: string
  trendStrokeWidth?: number
  trendWidth?: string
  trendGradient?: string
  trendGradientDirection?: TrendGradientDirection
  trendSampling?: number
  trendType?: TrendType
  trendDuration?: string
  trendBucketSize?: string
  trendAggregation?: AggregationFunction
  style?: Record<string, unknown>
}
export interface Component {
  component: 'oh-trend'
  config: Config
}

export const isConfig: ConfigGuardFn<Config> = (config: unknown): config is Config => {
  return guardConfig<Config>(config, isConfig.validationFn)
}

export const isComponent = (component: unknown, defaultConfig?: Config): component is Component => {
  return guardComponent<Component, Config>('oh-trend', component, isConfig, defaultConfig)
}

export {
  TrendGradientDirection,
  TrendType,
  AggregationFunction
}
