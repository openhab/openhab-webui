// Predefined option lists that widget parameters can reference by key, e.g. po(name, label, description, 'action').
// They live in their own module, so every widget definition gets them through helpers.ts regardless of import order.
import type { ParameterOption } from '@/api'

import { aggregationTypeOptions } from './chart/options.ts'

export const predefinedOptionsMap = {
  action: [
    { value: 'navigate', label: 'Navigate to page' },
    { value: 'command', label: 'Send command' },
    { value: 'toggle', label: 'Toggle Item' },
    { value: 'options', label: 'Command options' },
    { value: 'rule', label: 'Run scene, script or rule' },
    { value: 'popup', label: 'Open popup' },
    { value: 'popover', label: 'Open popover' },
    { value: 'sheet', label: 'Open sheet' },
    { value: 'photos', label: 'Open photo browser' },
    { value: 'group', label: 'Group details' },
    { value: 'analyzer', label: 'Analyze item(s)' },
    { value: 'url', label: 'Navigate to external URL' },
    { value: 'http', label: 'Send HTTP request' },
    { value: 'variable', label: 'Set Variable' }
  ],

  actionHttpMethod: [
    { value: 'GET', label: 'GET' },
    { value: 'POST', label: 'POST' },
    { value: 'PUT', label: 'PUT' },
    { value: 'DELETE', label: 'DELETE' }
  ],

  actionPageTransition: [
    { value: 'f7-circle', label: 'Circle' },
    { value: 'f7-cover', label: 'Cover' },
    { value: 'f7-cover-v', label: 'Cover from bottom' },
    { value: 'f7-dive', label: 'Dive' },
    { value: 'f7-fade', label: 'Fade' },
    { value: 'f7-flip', label: 'Flip' },
    { value: 'f7-parallax', label: 'Parallax' },
    { value: 'f7-push', label: 'Push' }
  ],

  actionAnalyzerChartType: [
    { value: '', label: 'Dynamic' },
    { value: 'day', label: 'Day' },
    { value: 'isoWeek', label: 'Week (starting on Mondays)' },
    { value: 'month', label: 'Month' },
    { value: 'year', label: 'Year' }
  ],

  actionAnalyzerCoordSystem: [
    { value: 'time', label: 'Time' },
    { value: 'aggregate', label: 'Aggregate' },
    { value: 'calendar', label: 'Calendar' }
  ],

  actionAnalyzerAggregation: aggregationTypeOptions
} satisfies Record<string, ParameterOption[]>

export type PredefinedOptionsKey = keyof typeof predefinedOptionsMap
