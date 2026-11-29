import type { Router } from 'framework7'

export function backFromCurrentRoute(router: Router.Router, url?: string, options: Router.RouteOptions = {}) {
  const noHistory = router.currentRoute?.route?.options?.browserHistory === false
  router.back(url, noHistory && options.browserHistory === undefined ? { ...options, browserHistory: false } : options)
}
