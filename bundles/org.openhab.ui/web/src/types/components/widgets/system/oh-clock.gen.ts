// note: this file is generated and should not be edited by hand

import { guardConfig, guardComponent, type ConfigGuardFn } from '@/types/widget-ts-template'
import {
  TimeFormat,
  Timezone,
  DateFormat
} from '../common.gen.ts'


export interface Config {
  timeFormat?: TimeFormat | string
  timezone?: Timezone | string
  dateFormat?: DateFormat | string
}
export interface Component {
  component: 'oh-clock'
  config: Config
}

export const isConfig: ConfigGuardFn<Config> = (config: unknown): config is Config => {
  return guardConfig<Config>(config, isConfig.validationFn)
}

export const isComponent = (component: unknown, defaultConfig?: Config): component is Component => {
  return guardComponent<Component, Config>('oh-clock', component, isConfig, defaultConfig)
}

export {
  TimeFormat,
  Timezone,
  DateFormat
}
