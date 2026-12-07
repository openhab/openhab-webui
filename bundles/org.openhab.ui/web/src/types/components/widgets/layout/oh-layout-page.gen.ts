// note: this file is generated and should not be edited by hand

import { guardConfig, guardComponent, type ConfigGuardFn } from '@/types/widget-ts-template'

export enum LayoutType {
  responsive = 'responsive',
  fixed = 'fixed'
}

export enum FixedType {
  grid = 'grid',
  canvas = 'canvas'
}

export interface Config {
  hideNavbar?: boolean
  hideSidebarIcon?: boolean
  showFullscreenIcon?: boolean
  label?: string
  layoutType?: LayoutType
  fixedType?: FixedType
  colNum?: number
  margin?: number
  verticalCompact?: boolean
  screenWidth?: number
  screenHeight?: number
  scale?: boolean
  imageUrl?: string
}
export interface Component {
  component: 'oh-layout-page'
  config: Config
}

export const isConfig: ConfigGuardFn<Config> = (config: unknown): config is Config => {
  return guardConfig<Config>(config, isConfig.validationFn)
}

export const isComponent = (component: unknown, defaultConfig?: Config): component is Component => {
  return guardComponent<Component, Config>('oh-layout-page', component, isConfig, defaultConfig)
}
