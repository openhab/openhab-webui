// note: this file is generated and should not be edited by hand

import { guardConfig, guardComponent, type ConfigGuardFn } from '@/types/widget-ts-template'
import {
  ChartType,
  type Period
} from '../common.gen.ts'


export enum Future {

}

export interface Config {
  chartType: ChartType
  period?: Period
  initialWeek?: number
  initialMonth?: string
  initialYear?: number
  future?: number
  formatterMaxDecimalPlaces?: number
  periodVisible?: boolean
  height?: string
}
export interface Component {
  component: 'oh-chart-page'
  config: Config
}

export const isConfig: ConfigGuardFn<Config> = (config: unknown): config is Config => {
  return guardConfig<Config>(config, isConfig.validationFn)
}

export const isComponent = (component: unknown, defaultConfig?: Config): component is Component => {
  return guardComponent<Component, Config>('oh-chart-page', component, isConfig, defaultConfig)
}

export {
  ChartType,
  type Period
}
