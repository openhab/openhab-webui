// definitions for the tab "widget"

import { WidgetDefinition, pt, pg } from '../helpers.ts'
import { hideNavbarParam, hideSidebarIconParam, showFullscreenIconParam } from '../pageAppearance.ts'

export const OhTabsPageDefinition = () =>
  new WidgetDefinition('oh-tabs-page', 'Tabbed page', 'Displays pages in a tabbed layout').paramGroup(pg('appearance', 'Appearance'), [
    hideNavbarParam(),
    hideSidebarIconParam(),
    showFullscreenIconParam()
  ])

export const OhTabDefinition = () =>
  new WidgetDefinition('oh-tab', 'Tab', 'Displays a widget in a tab').params([
    pt('title', 'Title', 'Title of the tab'),
    pt(
      'icon',
      'Icon',
      'Use <code>oh:iconName</code> (<a class="external text-color-theme-alt" target="_blank" href="https://www.openhab.org/link/icons">openHAB icon</a>), <code>f7:iconName</code> (<a class="external text-color-theme-alt" target="_blank" href="https://framework7.io/icons/">Framework7 icon</a>), <code>material:iconName</code> (<a class="external text-color-theme-alt" target="_blank" href="https://jossef.github.io/material-design-icons-iconfont/">Material icon</a>) or <code>iconify:iconSet:iconName</code> (<a class="external text-color-theme-alt" target="_blank" href="https://icon-sets.iconify.design">Iconify icon</a>, requires being online if not in cache)'
    ),
    pt('badge', 'Badge', 'Badge text to display').a(),
    pt('badgeColor', 'Badge Color', 'Color of the badge').a(),
    pt('page', 'Page', 'Page to display').c('page'),
    pt('pageConfig', 'Page Configuration', 'Parameters (props) to configure the page, if any').c('props')
  ])
