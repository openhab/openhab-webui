import { f7 } from 'framework7-vue'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUserStore } from '@/js/stores/useUserStore'
import type { HostNavbarAction } from './navbar'
import type { Framework7Events } from '@/types/framework7-extensions'

/**
 * The developer dock and log viewer buttons for the app's bar, shown when developer-icons.vue
 * shows them. `width` is the window width, from `$f7dim`.
 */
export function developerActions(width: number): HostNavbarAction[] {
  if (!useUserStore().isAdmin()) return []
  const runtime = useRuntimeStore()
  const actions: HostNavbarAction[] = []
  if (width >= 1280) {
    const open = runtime.showDeveloperDock
    actions.push({
      id: 'developer-dock',
      label: 'Developer dock',
      icon: { name: open ? 'f7:question_circle_fill' : 'f7:question_circle' },
      run: open
        ? () => f7.emit('toggleDeveloperDock' as Framework7Events)
        : () => f7.emit('selectDeveloperDock' as Framework7Events, { dock: 'help', helpTab: 'current' })
    })
  }
  if (!(runtime.pagePath || '').replace(/\?.*$/, '').startsWith('/developer/log-viewer')) {
    actions.push({
      id: 'log-viewer',
      label: 'Log viewer',
      icon: { name: runtime.showLogDock ? 'f7:square_list_fill' : 'f7:square_list' },
      run: () => f7.emit('toggleLogDock' as Framework7Events)
    })
  }
  return actions
}
