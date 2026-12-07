import { pb, type VisibilityFunction } from './helpers.ts'

/**
 * Appearance parameters shared by pages (layout pages, tabbed pages).
 * Factories are used so each definition gets its own parameter instances.
 */

export const hideNavbarParam = (visibility?: VisibilityFunction) => {
  const param = pb(
    'hideNavbar',
    'Hide Navigation bar',
    'Hide navigation bar on top when page is displayed (You can additionally hide the sidebar using its pin icon) (default false)'
  )
  return visibility ? param.v(visibility) : param
}

export const hideSidebarIconParam = () =>
  pb('hideSidebarIcon', 'Hide Sidebar Icon', "Don't show a menu icon in the top left corner when the sidebar is closed (default false)").v(
    (_value, configuration) => {
      return configuration.hideNavbar === true
    }
  )

export const showFullscreenIconParam = () =>
  pb('showFullscreenIcon', 'Show Fullscreen Icon', 'Show a fullscreen icon on the top right corner (default false)')
