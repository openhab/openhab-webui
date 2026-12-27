import * as api from '@/api'

export type AddonType = 'binding' | 'automation' | 'transformation' | 'persistence' | 'ui' | 'misc' | 'voice'

export const AddonIcons: Record<AddonType, string> = {
  binding: 'circle_grid_hex_fill',
  automation: 'wand_stars',
  transformation: 'function',
  persistence: 'download_circle',
  ui: 'play_rectangle',
  misc: 'rectangle_3_offgrid',
  voice: 'chat_bubble_2_fill'
}

export const AddonTitles: Record<AddonType, string> = {
  binding: 'Bindings',
  automation: 'Automation',
  transformation: 'Transformations',
  persistence: 'Persistence',
  ui: 'User Interfaces',
  misc: 'System Integrations',
  voice: 'Voice & Speech'
}

/**
 * Maps add-on types to the folder names used below `/addons/` on the website and in the docs source.
 */
export const AddonDocPaths: Record<AddonType, string> = {
  binding: 'bindings',
  automation: 'automation',
  transformation: 'transformations',
  persistence: 'persistence',
  ui: 'ui',
  misc: 'integrations',
  voice: 'voice'
}

/**
 * Featured add-ons per add-on type, also see https://github.com/openhab/openhab-website/blob/main/addons/index.md.
 */
export const AddonFeatured: Partial<Record<AddonType, string[]>> = {
  misc: ['homekit', 'mcp', 'openhabcloud', 'yamlcomposer'].map((id) => `misc-${id}`),
  automation: ['jsscripting', 'jrubyscripting', 'pythonscripting', 'groovyscripting'].map((id) => `automation-${id}`),
  persistence: ['rrd4j', 'mapdb', 'influxdb', 'jdbc-postgresql'].map((id) => `persistence-${id}`),
  transformation: ['jsonpath', 'map', 'regex'].map((id) => `transformation-${id}`),
  voice: ['microwakewordks', 'whisperstt', 'voskstt', 'pipertts'].map((id) => `voice-${id}`)
}

export const AddonSuggestionLabels: Record<string, { title: string; subtitle: string }> = {
  binding: {
    title: 'Suggested Bindings',
    subtitle: 'Suggested bindings, identified from network scan'
  },
  misc: {
    title: 'Suggested System Integration Add-ons',
    subtitle: 'Suggested system integrations, identified from network scan'
  },
  persistence: {
    title: 'Suggested Persistence Services',
    subtitle: 'Suggested backend connectors to store historical data, identified from network scan'
  },
  transformation: {
    title: 'Suggested Transformation Add-ons',
    subtitle:
      'Suggested transformation add-ons to translate raw values into processed or human-readable representations, identified from network scan'
  },
  voice: {
    title: 'Suggested Voice &amp; Speech Add-ons',
    subtitle: 'Convert between text and speech, interpret human language queries'
  }
}

export const AddonConnectionTypes: Record<string, { label: string; values: string[] }> = {
  cloud: {
    label: 'Cloud allowed',
    values: ['none', 'local', 'hybrid', 'cloud']
  },
  cloudConfig: {
    label: 'Optional cloud functionality',
    values: ['none', 'local', 'hybrid']
  },
  noCloud: {
    label: 'No cloud allowed',
    values: ['none', 'local']
  },
  noNetwork: {
    label: 'No LAN access',
    values: ['none']
  }
}

export const AddonRegionTypes: Record<string, string> = {
  exclude_other: 'All applicable for you',
  only_region: 'Only for your country',
  all: 'All'
}

export const ContentTypes: Record<string, string> = {
  'application/java-archive': 'Java Archive',
  'application/vnd.openhab.bundle': 'OSGi Bundle',
  'application/vnd.openhab.feature;type=karaf': 'Karaf Feature',
  'application/vnd.openhab.feature;type=karfile': 'Karaf KAR Archive',
  'application/vnd.openhab.ruletemplate': 'Rule Template',
  'application/vnd.openhab.uicomponent;type=widget': 'UI Widget',
  'application/vnd.openhab.uicomponent;type=blocks': 'Block Library'
}

export const Formats: Record<string, string> = {
  yaml_content: 'Inline YAML Code',
  json_content: 'Inline JSON Code',
  yaml_download_url: 'Linked YAML File',
  json_download_url: 'Linked JSON File',
  jar_download_url: 'Linked JAR file',
  kar_download_url: 'Linked KAR file',
  eclipse: 'Eclipse',
  karaf: 'Karaf'
}

export function defaultCompare(a1: api.Addon, a2: api.Addon): number {
  if (a1.installed && !a2.installed) return -1
  if (a2.installed && !a1.installed) return 1
  if (a1.verifiedAuthor && !a2.verifiedAuthor) return -1
  if (a2.verifiedAuthor && !a1.verifiedAuthor) return 1
  if (a1.properties && a2.properties) {
    if (typeof a1.properties.like_count === 'number' && typeof a2.properties.like_count === 'number') {
      if (a1.properties.like_count >= 0 && a2.properties.like_count >= 0 && a1.properties.like_count !== a2.properties.like_count) {
        return a1.properties.like_count > a2.properties.like_count ? -1 : 1
      }
    }

    if (typeof a1.properties.views === 'number' && typeof a2.properties.views === 'number') {
      if (a1.properties.views >= 0 && a2.properties.views >= 0 && a1.properties.views !== a2.properties.views) {
        return a1.properties.views > a2.properties.views ? -1 : 1
      }
    }
  }

  const nameOrId1 = a1.label || a1.id
  const nameOrId2 = a2.label || a2.id
  return nameOrId1.localeCompare(nameOrId2)
}

export function alphaCompare(a1: api.Addon, a2: api.Addon): number {
  const label1 = a1.label || a1.id
  const label2 = a2.label || a2.id
  return label1.localeCompare(label2)
}

export function metricCompare(metric: 'like_count' | 'views' | 'posts_count') {
  return (a1: api.Addon, a2: api.Addon) => {
    const value1 = a1.properties?.[metric]
    const value2 = a2.properties?.[metric]
    const number1 = typeof value1 === 'number' ? value1 : undefined
    const number2 = typeof value2 === 'number' ? value2 : undefined

    if (number1 === undefined && number2 === undefined) return alphaCompare(a1, a2)
    if (number1 === undefined) return 1
    if (number2 === undefined) return -1
    if (number1 !== number2) return number2 - number1
    return alphaCompare(a1, a2)
  }
}
