// A file stored broken in the service worker cache (e.g. an empty answer from a proxy) is never fetched again, as file
// names only change with their content. Main UI then stays blank. On a failed script, drop the cache and reload once.
;(function () {
  if (!('serviceWorker' in navigator)) return
  var KEY = 'openhab.ui:cacheRecovery'
  var PAUSE_MS = 5 * 60 * 1000

  function ours(url) {
    return typeof url === 'string' && url.indexOf(location.origin + '/assets/') === 0
  }

  function recover() {
    // offline the cache is all there is
    if (navigator.onLine === false) return
    try {
      var last = Number(sessionStorage.getItem(KEY))
      if (last && Date.now() - last < PAUSE_MS) return
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch (e) {
      return
    }
    var jobs = [
      navigator.serviceWorker.getRegistrations().then(function (registrations) {
        return Promise.all(
          registrations.map(function (registration) {
            return registration.unregister()
          })
        )
      })
    ]
    if (window.caches) {
      jobs.push(
        caches.keys().then(function (names) {
          return Promise.all(
            names.map(function (name) {
              return caches.delete(name)
            })
          )
        })
      )
    }
    Promise.all(jobs)
      .catch(function () {})
      .then(function () {
        location.reload()
      })
  }

  window.addEventListener(
    'error',
    function (event) {
      var target = event.target
      if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK') && ours(target.src || target.href)) {
        recover()
      }
    },
    true
  )
  window.addEventListener('vite:preloadError', recover)
  window.addEventListener('unhandledrejection', function (event) {
    var message = String((event.reason && event.reason.message) || event.reason || '')
    if (/dynamically imported module|module script/i.test(message) && message.indexOf('/assets/') >= 0) recover()
  })
})()
