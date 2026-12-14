// A file stored broken in the service worker cache (e.g. an empty answer from a proxy) is never fetched again, as file
// names only change with their content. Main UI then stays blank. When a file fails to load, replace the broken copies
// with fresh ones from the server, then reload if Main UI hasn't started yet, or offer a reload if it has.
;(function () {
  if (!('serviceWorker' in navigator) || !window.caches || !window.fetch) return
  var KEY = 'openhab.ui:cacheRecovery'
  var PAUSE_MS = 5 * 60 * 1000
  var ASSETS = location.origin + '/assets/'
  // Workbox names its precache after the registration scope. HABot has its own scope, and with it its own cache.
  var PRECACHE_SUFFIX = '-' + location.origin + '/'
  // An empty dependency fails linking, not loading
  var LINK_ERROR = /does not provide an export|import not found|requested module/i
  var unloading = false
  var running = false

  function ours(url) {
    return typeof url === 'string' && url.indexOf(ASSETS) === 0
  }

  function withoutQuery(url) {
    return url.split('?')[0].split('#')[0]
  }

  function resolve(url, base) {
    try {
      return withoutQuery(new URL(url, base || ASSETS).href)
    } catch (e) {
      return null
    }
  }

  function mounted() {
    return !!(performance.getEntriesByName && performance.getEntriesByName('app-mounted').length)
  }

  function paused() {
    try {
      var last = Number(sessionStorage.getItem(KEY))
      if (last && Date.now() - last < PAUSE_MS) return true
      sessionStorage.setItem(KEY, String(Date.now()))
      return false
    } catch (e) {
      return true
    }
  }

  function isEmpty(response) {
    return response
      ? response.blob().then(function (blob) {
          return blob.size === 0
        })
      : Promise.resolve(true)
  }

  // The query string keeps the request away from the precache and the HTTP cache entry of the real URL
  function serverServes(url) {
    return fetch(url + '?cacheRecovery=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
      .then(function (response) {
        return response.ok ? isEmpty(response) : true
      })
      .then(function (empty) {
        return !empty
      })
      .catch(function () {
        return false
      })
  }

  // Lists Main UI's precache entries that are empty, and the one of the file that failed
  function findBroken(failedUrl) {
    return caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names
            .filter(function (name) {
              return name.indexOf('workbox-precache') === 0 && name.slice(-PRECACHE_SUFFIX.length) === PRECACHE_SUFFIX
            })
            .map(function (name) {
              return caches.open(name).then(function (cache) {
                return cache.keys().then(function (requests) {
                  return Promise.all(
                    requests.map(function (request) {
                      var url = withoutQuery(request.url)
                      if (!ours(url)) return null
                      return cache
                        .match(request)
                        .then(isEmpty)
                        .then(function (empty) {
                          return empty || url === failedUrl ? { cache: cache, request: request, url: url, empty: empty } : null
                        })
                    })
                  )
                })
              })
            })
        )
      })
      .then(function (perCache) {
        return [].concat.apply([], perCache).filter(Boolean)
      })
  }

  function recover(failedUrl) {
    if (unloading || running) return
    failedUrl = failedUrl && ours(failedUrl) ? withoutQuery(failedUrl) : null
    running = true
    findBroken(failedUrl)
      .then(function (entries) {
        // The error often names the file that imports the broken one, so check the server with an empty file first
        var urls = []
        entries.forEach(function (entry) {
          if (entry.empty) urls.push(entry.url)
        })
        if (failedUrl && urls.indexOf(failedUrl) < 0) urls.push(failedUrl)
        if (!urls.length) return false
        return serverServes(urls[0]).then(function (healthy) {
          // A server that is down or answers badly would only replace a working copy with a broken one
          if (!healthy || paused()) return false
          return Promise.all(
            entries.map(function (entry) {
              return entry.cache.delete(entry.request)
            })
          )
            .then(function () {
              // 'reload' skips the HTTP cache, which would otherwise answer the revalidation of a broken copy with
              // a 304. The service worker misses its precache and goes to the network, but doesn't store the answer,
              // so the fresh copy is put back here to keep Main UI working offline.
              return Promise.all(
                urls.map(function (url) {
                  return fetch(url, { cache: 'reload', credentials: 'same-origin' })
                    .then(function (response) {
                      if (!response.ok) return
                      return response.blob().then(function (blob) {
                        if (!blob.size) return
                        return Promise.all(
                          entries
                            .filter(function (entry) {
                              return entry.url === url
                            })
                            .map(function (entry) {
                              return entry.cache.put(
                                entry.request,
                                new Response(blob, { status: response.status, headers: response.headers })
                              )
                            })
                        )
                      })
                    })
                    .catch(function () {})
                })
              )
            })
            .then(function () {
              return true
            })
        })
      })
      .catch(function () {
        return false
      })
      .then(function (repaired) {
        running = false
        if (!repaired || unloading) return
        if (mounted()) {
          // A reload now could throw away unsaved work
          window.dispatchEvent(new CustomEvent('openhab:cache-repaired'))
        } else {
          location.reload()
        }
      })
  }

  window.addEventListener('pagehide', function () {
    unloading = true
  })
  window.addEventListener('beforeunload', function () {
    unloading = true
  })

  window.addEventListener(
    'error',
    function (event) {
      var target = event.target
      if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
        recover(target.src || target.href)
      } else if (!mounted() && LINK_ERROR.test(String(event.message || ''))) {
        var named = /module ['"]([^'"]+)['"]/.exec(event.message)
        recover(named ? resolve(named[1], event.filename) : null)
      }
    },
    true
  )

  // Vite fires this for any rejected import. Only failed downloads and failed linking are a cache problem; a chunk
  // that loads and then throws is not.
  window.addEventListener('vite:preloadError', function (event) {
    var message = String((event.payload && event.payload.message) || '')
    var linking = LINK_ERROR.test(message)
    if (!linking && !/failed to fetch|error loading|unable to preload/i.test(message)) return
    var named = linking ? /module ['"]([^'"]+)['"]/.exec(message) : /(\S*\/assets\/\S+?\.(?:js|css))/.exec(message)
    recover(named ? resolve(named[1]) : null)
  })
})()
