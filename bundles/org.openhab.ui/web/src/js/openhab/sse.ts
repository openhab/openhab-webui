import { EventSourcePolyfill, NativeEventSource } from 'event-source-polyfill'
import { getAccessToken, getTokenInCustomHeader, getBasicCredentials, onAccessTokenChange } from './auth'
import type { ItemState } from '../stores/useStatesStore'

/**
 * A logical Server-Sent Events (SSE) connection handle that tracks the underlying EventSource instance and reconnection/keepalive states.
 */
export interface SSEConnection {
  /**
   * The fully resolved absolute URL of the connection endpoint.
   */
  readonly url: string
  /**
   * The current underlying EventSource instance used by this logical connection.
   * Updated automatically when a reconnection occurs.
   */
  currentEventSource: EventSource | null
  /**
   * A flag indicating whether this connection has been explicitly closed.
   * If true, it prevents further reconnection attempts and ignores any pending timer callbacks or stream events.
   */
  closed: boolean
  /**
   * The timeout job ID for the schedules reconnection attempt.
   * Used to cancel pending reconnects when the connection is explicitly closed.
   * Only present if the underlying EventSource connection has been lost.
   */
  reconnectTimeout: number | null
  /**
   * The timeout job ID for the active keepalive/heartbeat timer.
   * Used to track if the server stops sending heartbeat signals.
   * Only present if the server sent a {@code alive} heartbeat message.
   */
  keepaliveTimer: number | null
  /**
   * Timestamp (ms since epoch) of the last received `alive` heartbeat, or 0 if none was received on the current EventSource.
   */
  lastAlive: number
  /**
   * The heartbeat interval in seconds announced by the server in its last `alive` message.
   */
  keepaliveSeconds: number
  /**
   * Establishes or resets the keepalive/heartbeat timer.
   * Starts a timer for <code>seconds + 2</code> seconds. If no heartbeat is received before the timer expires,
   * the heartbeat callback is triggered with `false` and the connection is re-established (with backoff on repeated expiries).
   *
   * @param seconds the heartbeat interval in seconds
   */
  setKeepalive: (seconds?: number) => void
  /**
   * Whether the stream is considered lost: the keepalive timer expired, the last heartbeat is older than
   * the announced interval + 2 seconds (e.g. timers were frozen while the device slept) or the stream reported an error.
   */
  isStale: () => boolean
  /**
   * Whether the server rejected the credentials of the current EventSource (401), so it is not reconnected automatically.
   */
  isAuthRejected: () => boolean
  /**
   * Closes the current EventSource and immediately opens a new one, cancelling any pending reconnect.
   * Does nothing if the connection has been closed explicitly.
   */
  reconnect: () => void
  /**
   * Clears the active keepalive/heartbeat timer and clear the timeout job ID.
   */
  clearKeepalive: () => void
}

let openSSEClients: SSEConnection[] = []

type ReadyCallback = (data: string) => void
type MessageCallback = (data: any) => void
type StateMessageCallback = (data: Record<string, ItemState>) => void
type ErrorCallback = () => void
type HeartbeatCallback = (isAlive: boolean) => void

/**
 * Creates and initializes a new Server-Sent Events (SSE) connection.
 */
function newSSEConnection(
  path: string,
  readyCallback: ReadyCallback | undefined,
  messageCallback: MessageCallback,
  errorCallback: ErrorCallback,
  heartbeatCallback: HeartbeatCallback | undefined
): SSEConnection {
  let reconnectSeconds = 1
  // Number of consecutive keepalive expiries without a heartbeat in between, used for the backoff
  let keepaliveExpiries = 0
  let streamLost = false
  // Set when the server rejected our credentials (401): automatic reconnects must not retry them
  let authRejected = false

  // Single place that schedules a reconnect: cancels an already scheduled one first
  function queueReconnect(delayMs: number) {
    cancelQueuedReconnect()
    connection.reconnectTimeout = setTimeout(() => {
      connection.reconnectTimeout = null
      connection.reconnect()
    }, delayMs)
  }

  // Cancels a pending (queued) reconnect, e.g. when the current stream proved to be alive again
  function cancelQueuedReconnect() {
    if (connection.reconnectTimeout) clearTimeout(connection.reconnectTimeout)
    connection.reconnectTimeout = null
  }

  const connection: SSEConnection = {
    url: '',
    currentEventSource: null,
    closed: false,
    reconnectTimeout: null,
    keepaliveTimer: null,
    lastAlive: 0,
    keepaliveSeconds: 10,
    setKeepalive(seconds: number = 10) {
      console.debug('Setting keepalive interval seconds', seconds)
      this.clearKeepalive()
      this.keepaliveSeconds = seconds
      this.keepaliveTimer = setTimeout(
        () => {
          console.warn('SSE timeout error')
          connection.keepaliveTimer = null
          streamLost = true
          if (heartbeatCallback) {
            heartbeatCallback(false)
          }
          // The TCP connection is often dead without the browser noticing (sleep, network change),
          // so do not wait for the browser: replace the EventSource. The first expiry reconnects
          // right away, repeated expiries back off up to 10 seconds.
          // Nothing to gain while offline or hidden: the online/visibilitychange handlers pick up the
          // stale connection (streamLost is set) as soon as that changes
          if (!navigator.onLine || document.visibilityState === 'hidden') {
            console.debug('SSE: keepalive expired while offline/hidden, waiting for online/visibilitychange')
            return
          }
          keepaliveExpiries++
          const delay = keepaliveExpiries <= 1 ? 0 : Math.min(Math.pow(2, keepaliveExpiries - 1), 10) * 1000
          console.debug(`SSE: reconnecting after keepalive timeout in ${delay} ms (expiry #${keepaliveExpiries})`)
          queueReconnect(delay)
        },
        (seconds + 2) * 1000
      )
    },
    isStale() {
      if (this.closed || authRejected) return false
      if (streamLost) return true
      return this.lastAlive > 0 && Date.now() - this.lastAlive > (this.keepaliveSeconds + 2) * 1000
    },
    isAuthRejected() {
      return !this.closed && authRejected
    },
    reconnect() {
      if (this.closed) return
      console.debug(`SSE: reconnecting ${this.url}`)
      if (this.reconnectTimeout) {
        clearTimeout(this.reconnectTimeout)
        this.reconnectTimeout = null
      }
      this.clearKeepalive()
      if (this.currentEventSource) {
        this.currentEventSource.close()
        this.currentEventSource = null
      }
      this.lastAlive = 0
      // The newly armed keepalive detects failure of the new stream
      streamLost = false
      authRejected = false
      this.currentEventSource = initEventSource()
      // Make sure a connection attempt that hangs silently is retried too. The first heartbeat can take up
      // to a full interval after the stream opened, so allow twice the usual time without changing the interval.
      const interval = this.keepaliveSeconds
      this.setKeepalive(interval * 2)
      this.keepaliveSeconds = interval
    },
    clearKeepalive() {
      if (this.keepaliveTimer) {
        clearTimeout(this.keepaliveTimer)
      }
      this.keepaliveTimer = null
    }
  }

  // Core initialization logic
  function initEventSource(): EventSource {
    const headers: Record<string, string> = {}
    // Setup headers for authentication.
    // We make sure to always use the latest token here, otherwise it may
    // have already expired when initEventSource() is called again after
    // a connection failure.
    const accessToken = getAccessToken()
    if (accessToken) {
      if (getTokenInCustomHeader()) {
        headers['X-OPENHAB-TOKEN'] = accessToken
      } else {
        headers['Authorization'] = 'Bearer ' + accessToken
      }
    }
    const basicCreds = getBasicCredentials()
    if (basicCreds) {
      headers['Authorization'] = 'Basic ' + btoa(basicCreds.id + ':' + basicCreds.password)
    }

    let newEventSource: EventSource

    if (Object.keys(headers).length > 0) {
      // Use EventSourcePolyfill when headers are needed
      newEventSource = new EventSourcePolyfill(path, { headers })
    } else {
      // Use NativeEventSource when no custom headers are needed
      newEventSource = new NativeEventSource(path)
    }

    // Callbacks and timers of an EventSource that has been replaced must not act on the connection
    const isCurrent = () => !connection.closed && connection.currentEventSource === newEventSource

    // Event handlers
    if (readyCallback) {
      newEventSource.addEventListener('ready', (e: MessageEvent) => {
        if (!isCurrent()) return
        readyCallback(e.data as string)
      })
    }

    newEventSource.addEventListener('alive', (e: MessageEvent) => {
      if (!isCurrent()) return
      // Type 'e.data' is string, parse to get the object with 'interval'
      let evt: { interval: number }
      try {
        evt = JSON.parse(e.data as string) as { interval: number }
        connection.lastAlive = Date.now()
        keepaliveExpiries = 0
        cancelQueuedReconnect()
        streamLost = false
        connection.setKeepalive(evt.interval)
      } catch (error) {
        console.error('Failed to parse "alive" message data:', error)
        if (heartbeatCallback) heartbeatCallback(false)
        return
      }

      if (heartbeatCallback) heartbeatCallback(true)
    })

    newEventSource.onmessage = (event: MessageEvent) => {
      if (!isCurrent()) return
      let evt: unknown
      try {
        evt = JSON.parse(event.data as string)
      } catch (error) {
        console.error('Failed to parse SSE message data:', error)
        return
      }
      messageCallback(evt)
    }

    newEventSource.onopen = (event: Event) => {
      if (!isCurrent()) return
      reconnectSeconds = 1 // Reset reconnection delay on successful open
    }

    newEventSource.onerror = (event: Event) => {
      if (!isCurrent()) return
      console.warn('SSE error')
      streamLost = true
      // Keep the watchdog armed while the browser retries on its own (CONNECTING), stop it only once closed for good
      if (newEventSource.readyState === 2) connection.clearKeepalive()
      if (errorCallback) {
        errorCallback()
      }

      const scheduleReconnect = () => {
        console.debug(`Attempting SSE reconnection in ${reconnectSeconds} seconds...`)
        const delay = reconnectSeconds * 1000
        reconnectSeconds = Math.min(reconnectSeconds * 2, 10)
        queueReconnect(delay)
      }

      // Handle reconnection logic
      // Note: readyState === 2 is defined as CLOSED in EventSource spec
      if (newEventSource.readyState === 2) {
        console.log('%c=!= Event source connection broken...', 'background-color: red; color: white')

        // Since SSE hides the response status, do a regular fetch to figure out if our credentials are rejected or not
        fetch(path, { method: 'HEAD', headers: headers })
          .then((response) => {
            if (!isCurrent()) return
            if (response.status === 401) {
              // The access token may have been refreshed in the meantime, e.g. right after waking up from sleep
              if (getAccessToken() !== accessToken) {
                console.debug(`SSE: The server responded with "${response.status}", but the access token has changed since, reconnecting.`)
                connection.reconnect()
                return
              }
              console.debug(`SSE: The server responded with "${response.status}", aborting reconnect.`)
              authRejected = true
              cancelQueuedReconnect()
              newEventSource.close()
              connection.clearKeepalive()
            } else {
              scheduleReconnect()
            }
          })
          .catch((err) => {
            if (!isCurrent()) return
            console.debug(`SSE: Couldn't connect to the server, scheduling reconnect: ${err}`)
            scheduleReconnect()
          })
      }
    }

    return newEventSource
  }

  const es = initEventSource()
  connection.currentEventSource = es
  interface MutableSSEConnection extends SSEConnection {
    url: string
  }
  ;(connection as MutableSSEConnection).url = es.url

  openSSEClients.push(connection)
  console.debug(`new SSE connection: ${connection.url}, ${openSSEClients.length} open`)
  console.debug(openSSEClients)
  return connection
}

/**
 * Reconnects all open SSE connections whose stream is considered lost.
 * Called when the page becomes visible again or the browser comes back online.
 */
function reconnectStaleConnections(reason: string) {
  for (const conn of [...openSSEClients]) {
    if (conn.isStale()) {
      console.info(`SSE: ${reason}, stream of ${conn.url} is stale, reconnecting`)
      conn.reconnect()
    }
  }
}

/**
 * Reconnects all open SSE connections whose credentials have been rejected, as a new access token is available.
 * Called when the access token has changed, e.g. because an expired token was refreshed after waking up from sleep.
 */
function reconnectAuthRejectedConnections() {
  for (const conn of [...openSSEClients]) {
    if (conn.isAuthRejected()) {
      console.info(`SSE: access token changed, retrying rejected connection ${conn.url}`)
      conn.reconnect()
    }
  }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  // Wait a moment after waking up, buffered alive events may not have been processed yet
  const onVisible = () => {
    if (document.visibilityState === 'visible') setTimeout(() => reconnectStaleConnections('page visible'), 1000)
  }
  const onOnline = () => reconnectStaleConnections('browser online')
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
  const removeAccessTokenListener = onAccessTokenChange(reconnectAuthRejectedConnections)
  import.meta.hot?.dispose(() => {
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onOnline)
    removeAccessTokenListener()
  })
}

const SSEService = {
  /**
   * Connect to a generic SSE endpoint.
   * @param path path to connect to, e.g. `/rest/events`
   * @param topics array of event topics)
   * @param messageCallback callback to handle incoming messages
   * @param errorCallback error callback
   * @param heartbeatCallback heartbeat callback
   */
  connect(
    path: string,
    topics: string[],
    messageCallback: MessageCallback,
    errorCallback: ErrorCallback,
    heartbeatCallback?: HeartbeatCallback
  ): SSEConnection {
    return newSSEConnection(path, undefined, messageCallback, errorCallback, heartbeatCallback)
  },

  /**
   * Connect to the state tracking SSE endpoint (e.g., for item states).
   * @param path path to connect to
   * @param readyCallback ready callback
   * @param updateCallback callback to handle state updates (messages)
   * @param errorCallback error callback
   * @param [heartbeatCallback] heartbeat callback
   */
  connectStateTracker(
    path: string,
    readyCallback: ReadyCallback,
    updateCallback: StateMessageCallback,
    errorCallback: ErrorCallback,
    heartbeatCallback?: HeartbeatCallback
  ): SSEConnection {
    return newSSEConnection(path, readyCallback, updateCallback, errorCallback, heartbeatCallback)
  },

  /**
   * Close the given SSE connection.
   * @param conn the SSE connection to close
   */
  close(conn: SSEConnection): void {
    if (!conn) return

    const index = openSSEClients.indexOf(conn)
    if (index >= 0) {
      openSSEClients.splice(index, 1)
    }

    console.debug(`SSE connection closed: ${conn.url}, ${openSSEClients.length} open`)
    console.debug(openSSEClients)

    conn.closed = true
    conn.clearKeepalive()
    if (conn.reconnectTimeout) {
      clearTimeout(conn.reconnectTimeout)
      conn.reconnectTimeout = null
    }
    if (conn.currentEventSource) {
      conn.currentEventSource.close()
      conn.currentEventSource = null
    }
  }
}

export default SSEService
