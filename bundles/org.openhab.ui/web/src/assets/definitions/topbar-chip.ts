// parameter group & parameters definitions for a chip of the top status bar
import type { ConfigDescriptionParameterGroup } from '@/api'
import { HOUSE_KINDS } from '@/js/topbar/house-status'
import { COLOR_NAMES } from '@/js/topbar/topbar-eval'

import { actionGroup, actionParams } from './widgets/actions.ts'
import { pg, pi, pn, po, pt, type Parameter } from './widgets/helpers.ts'

const kindIs =
  (...kinds: string[]) =>
  (_value: unknown, configuration: Record<string, unknown>): boolean =>
    kinds.includes((configuration.kind as string | undefined) ?? 'item')

export const chipParameterGroups = (): ConfigDescriptionParameterGroup[] => [
  pg('source', 'Source', 'What the chip shows'),
  pg('format', 'Value', 'How the value reads'),
  pg('look', 'Look', 'Icon, words and colors'),
  pg('attention', 'Attention', 'What makes the chip stand out'),
  pg('visibility', 'Visibility', 'When the chip shows and how soon it is kept on a narrow screen'),
  actionGroup(undefined, 'Tap action', 'What happens when the chip is tapped; without one the chip opens its Items')
]

/** The parameters of a chip; `houseLabel` names a house status in the language of the page. */
export const chipParameters = (houseLabel: (id: string) => string): Parameter[] => [
  po('kind', 'Kind', 'Where the value comes from', [
    { value: 'item', label: 'An Item' },
    { value: 'semantic', label: 'House status (from the semantic model)' },
    { value: 'group', label: 'A Group of Items (count, sum, average, minimum, maximum)' },
    { value: 'expression', label: 'An expression' }
  ])
    .d('item')
    .g('source'),
  pi('item', 'Item', 'The Item whose state is shown').g('source').v(kindIs('item')),
  po(
    'preset',
    'Measure',
    'What is counted or averaged in the house, found from the semantic model',
    HOUSE_KINDS.map((k) => ({ value: k.id, label: houseLabel(k.id) }))
  )
    .g('source')
    .v(kindIs('semantic')),
  pi('group', 'Group', 'The Group whose members are combined').g('source').v(kindIs('group')),
  po(
    'aggregate',
    'Combine',
    'How the members are combined. Units are not converted: a sum, average, minimum or maximum takes the unit most members have, with the members that have none, and leaves out the members with another unit',
    [
      { value: 'count', label: 'Count' },
      { value: 'sum', label: 'Sum' },
      { value: 'avg', label: 'Average' },
      { value: 'min', label: 'Minimum' },
      { value: 'max', label: 'Maximum' }
    ]
  )
    .d('count')
    .g('source')
    .v(kindIs('group')),
  pt(
    'when',
    'Only members where',
    'Count or combine only members whose state matches, such as <code>&gt; 20</code>, <code>= OFFLINE</code>, <code>contains door</code> or <code>10..20</code>. Without it a count takes the members that are on, open or above zero.'
  )
    .g('source')
    .v(kindIs('group')),
  pt(
    'expression',
    'Expression',
    'A widget expression, for example <code>=items.Ping_ms.numericState &gt; 100 ? "slow" : "ok"</code> or <code>=@\'Wan_Traffic\'</code>. The Items it reads are found from its text.'
  )
    .g('source')
    .v(kindIs('expression')),

  pn(
    'decimals',
    'Decimals',
    'Digits after the point; without it the state is shown as the server formats it, and a sum or average of a Group with at most two decimals, or two significant digits when it is smaller than 0.005'
  ).g('format'),
  pt('unit', 'Unit', 'Replaces the unit of the state; use a space to show none').g('format'),
  pt('valueMap', 'State names', 'Words for states, one per entry, such as <code>ON=Online</code> or <code>OFF=Offline</code>')
    .m()
    .g('format'),

  pt(
    'icon',
    'Icon',
    'Use <code>oh:iconName</code> (<a class="external text-color-theme-alt" target="_blank" href="https://www.openhab.org/link/icons">openHAB icon</a>), <code>f7:iconName</code> (<a class="external text-color-theme-alt" target="_blank" href="https://framework7.io/icons/">Framework7 icon</a>), <code>material:iconName</code> or <code>iconify:iconSet:iconName</code>'
  ).g('look'),
  pt('label', 'Label', 'Names the chip in the list of chips, on hover and for screen readers').g('look'),
  pt('word', 'Short word', 'Shown after the value when the bar has room, such as <code>open</code> or <code>ms</code>').g('look'),
  pt(
    'colorRules',
    'Color rules',
    'One rule per entry, the first that matches wins: <code>&gt; 100 : orange</code>, <code>OFFLINE : red</code>, <code>10..20 : green</code>, <code>* : gray</code>. Colors are ' +
      COLOR_NAMES.map((name) => `<code>${name}</code>`).join(', ') +
      ' or a hex, rgb() or hsl() color such as <code>#ff8800</code>; other color names are not used.'
  )
    .m()
    .g('look'),

  pt(
    'attention',
    'Needs attention when',
    'One rule per entry, the first that matches wins, with a level after the colon: <code>&gt; 0 : attention</code>, <code>OFFLINE : alert</code>, <code>=items.Alarm_Armed.state == "ON" : alert</code>. Without a level it means attention; <code>* : info</code> keeps a chip calm. A chip that needs attention is highlighted and always stays on the bar, where it is set up; in a phone row that scrolls it comes first. The house counts already do this for open windows, doors, gates and locks, low batteries and alarms.'
  )
    .m()
    .g('attention'),

  po('showWhen', 'Show', 'When the chip is on the bar', [
    { value: 'always', label: 'Always' },
    { value: 'nonzero', label: 'Unless the value is 0' },
    { value: 'known', label: 'Unless the state is unknown' },
    { value: 'expression', label: 'When an expression is true' }
  ]).g('visibility'),
  pt(
    'showExpression',
    'Show when',
    'An expression such as <code>=items.Internet_Online.state != "ON"</code> to show a problem only when there is one'
  )
    .g('visibility')
    .v((_v, configuration) => configuration.showWhen === 'expression'),
  po(
    'audience',
    'Show to',
    'Who sees this chip, on top of who sees the bar. This only hides the chip on the screen; it does not protect the Items it reads',
    [
      { value: 'all', label: 'Everyone who sees the bar' },
      { value: 'users', label: 'Logged-in users' },
      { value: 'admins', label: 'Administrators only' }
    ]
  ).g('visibility'),
  pn(
    'priority',
    'Priority',
    'The lowest numbers stay on the bar when it is too narrow. In a phone row that scrolls they also come first, after the chips that need attention, so they are the ones you see without swiping. Chips of equal priority keep their order.'
  ).g('visibility'),

  ...actionParams()
]
