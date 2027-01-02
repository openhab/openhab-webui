// A file stored broken in the service worker cache (e.g. an empty answer from a proxy) is never fetched again, as file
// names only change with their content. Main UI then stays blank. When a file fails to load or Main UI doesn't start,
// replace the broken copies with fresh ones from the server, then reload if Main UI hasn't started yet, or offer a
// reload if it has.
;(function () {
  if (!('serviceWorker' in navigator) || !window.caches || !window.fetch) return
  var KEY = 'openhab.ui:cacheRecovery'
  var PAUSE_MS = 5 * 60 * 1000
  var ASSETS = location.origin + '/assets/'
  // Workbox names its precache after the registration scope. HABot has its own scope, and with it its own cache.
  var PRECACHE_SUFFIX = '-' + location.origin + '/'
  var STARTUP_MS = 10 * 1000
  // An empty dependency fails linking, not loading. Safari words both differently and names no file.
  var LINK_ERROR = /does not provide an export|import not found|requested module|importing binding name/i
  var DOWNLOAD_ERROR = /failed to fetch|error loading|unable to preload|importing a module script failed/i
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

  // The query string keeps the request away from the precache and the HTTP cache entry of the real URL
  function fetchFresh(url) {
    return fetch(url + '?cacheRecovery=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
      .then(function (response) {
        if (!response.ok || /text\/html/i.test(response.headers.get('Content-Type') || '')) return null
        return response.blob().then(function (blob) {
          // The body is already decoded, so a copied Content-Encoding or Content-Length would be wrong
          return blob.size ? { blob: blob, type: response.headers.get('Content-Type') || blob.type } : null
        })
      })
      .catch(function () {
        return null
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
                        .then(function (response) {
                          return response ? response.blob() : null
                        })
                        .then(function (blob) {
                          var size = blob ? blob.size : 0
                          return !size || url === failedUrl ? { cache: cache, request: request, url: url, size: size } : null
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

  // Resolves to the number of entries replaced. An entry is only overwritten with a fresh copy that loaded fine, so a
  // server that is down or answers badly leaves the cache as it was.
  function repair(entries) {
    var urls = []
    entries.forEach(function (entry) {
      if (urls.indexOf(entry.url) < 0) urls.push(entry.url)
    })
    return Promise.all(
      urls.map(function (url) {
        return fetchFresh(url).then(function (fresh) {
          if (!fresh) return 0
          return Promise.all(
            entries
              .filter(function (entry) {
                // The error often names the healthy file that imports the broken one
                return entry.url === url && entry.size !== fresh.blob.size
              })
              .map(function (entry) {
                return entry.cache
                  .put(entry.request, new Response(fresh.blob, { status: 200, headers: { 'Content-Type': fresh.type } }))
                  .then(
                    function () {
                      return 1
                    },
                    function () {
                      return 0
                    }
                  )
              })
          ).then(sum)
        })
      })
    ).then(sum)
  }

  function sum(counts) {
    return counts.reduce(function (a, b) {
      return a + b
    }, 0)
  }

  function recover(failedUrl) {
    if (unloading || running) return
    failedUrl = failedUrl && ours(failedUrl) ? withoutQuery(failedUrl) : null
    running = true
    findBroken(failedUrl)
      .then(repair)
      .catch(function () {
        return 0
      })
      .then(function (replaced) {
        running = false
        if (!replaced || unloading) return
        if (mounted()) {
          // A reload now could throw away unsaved work
          window.dispatchEvent(new CustomEvent('openhab:cache-repaired'))
        } else if (!paused()) {
          location.reload()
        }
      })
  }

  window.addEventListener('pagehide', function () {
    unloading = true
  })
  window.addEventListener('pageshow', function () {
    unloading = false
  })
  // Also fires for links that start a download or open another app, and the page stays
  window.addEventListener('beforeunload', function () {
    unloading = true
    setTimeout(function () {
      unloading = false
    }, 3000)
  })

  // An empty script or stylesheet loads without an error, so a blank page is only noticed by Main UI not starting
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (!mounted()) recover(null)
    }, STARTUP_MS)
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
    if (!linking && !DOWNLOAD_ERROR.test(message)) return
    var named = linking ? /module ['"]([^'"]+)['"]/.exec(message) : /(\S*\/assets\/\S+?\.(?:js|css))/.exec(message)
    recover(named ? resolve(named[1]) : null)
  })
})()
