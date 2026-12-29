import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sse, { type SSEConnection } from './sse'

vi.mock('event-source-polyfill', () => {
  class MockEventSource {
    url: string
    options: any
    readyState: number = 0 // CONNECTING
    listeners: Record<string, ((...args: any[]) => void)[]> = {}
    onmessage: ((ev: MessageEvent) => void) | null = null
    onopen: ((ev: Event) => void) | null = null
    onerror: ((ev: Event) => void) | null = null

    constructor(url: string, options?: any) {
      this.url = url
      this.options = options
      if (!(global as any).mockEventSourceInstances) {
        ;(global as any).mockEventSourceInstances = []
      }
      ;(global as any).mockEventSourceInstances.push(this)
    }

    addEventListener(type: string, listener: any) {
      if (!this.listeners[type]) this.listeners[type] = []
      this.listeners[type].push(listener)
    }

    removeEventListener(type: string, listener: any) {
      if (!this.listeners[type]) return
      this.listeners[type] = this.listeners[type].filter((l) => l !== listener)
    }

    close() {
      this.readyState = 2 // CLOSED
    }
  }

  return {
    EventSourcePolyfill: MockEventSource,
    NativeEventSource: MockEventSource
  }
})

const auth = vi.hoisted(() => ({
  accessToken: 'mock-token' as string | null,
  tokenInCustomHeader: false,
  // registered once, when sse.ts is loaded
  tokenListeners: [] as (() => void)[]
}))

vi.mock('./auth', () => ({
  getAccessToken: () => auth.accessToken,
  getTokenInCustomHeader: () => auth.tokenInCustomHeader,
  getBasicCredentials: () => null,
  onAccessTokenSet: (listener: () => void) => {
    auth.tokenListeners.push(listener)
    return () => {}
  }
}))

function setAccessToken(token: string) {
  auth.accessToken = token
  auth.tokenListeners.forEach((listener) => listener())
}

describe('SSE Connection and Reconnect', () => {
  beforeEach(() => {
    auth.accessToken = 'mock-token'
    auth.tokenInCustomHeader = false
    ;(global as any).mockEventSourceInstances = []
    vi.useFakeTimers()
    global.fetch = vi.fn().mockResolvedValue({ status: 200 })
  })

  afterEach(() => {
    openConnections.splice(0).forEach((conn) => sse.close(conn))
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  function getInstances(): any[] {
    return (global as any).mockEventSourceInstances || []
  }

  // Closed after each test even if it fails, so later tests are not affected by its connections
  const openConnections: SSEConnection[] = []
  function connect(): SSEConnection {
    const conn = sse.connect(
      '/rest/events',
      [],
      () => {},
      () => {}
    )
    openConnections.push(conn)
    return conn
  }

  it('should track logical connection separately and close all underlying connections', async () => {
    // 1. Establish SSE connection
    const conn = sse.connect(
      '/rest/events',
      [],
      () => {},
      () => {}
    )
    const instances = getInstances()
    expect(instances.length).toBe(1)
    const es1 = instances[0]
    expect(conn.currentEventSource).toBe(es1)

    // Simulate connection failure (readyState = 2, triggers onerror)
    es1.readyState = 2
    if (es1.onerror) {
      es1.onerror({} as Event)
    }

    // Wait for the fetch and verify reconnect schedules a timeout
    await Promise.resolve() // let fetch promise resolve
    expect(global.fetch).toHaveBeenCalledWith('/rest/events', expect.any(Object))

    // 2. Reconnection timer should be set for 1 second
    // Advance timers by 1 second to trigger the reconnect
    await vi.advanceTimersByTimeAsync(1000)

    // A new EventSource should have been instantiated on reconnect
    expect(instances.length).toBe(2)
    const es2 = instances[1]
    expect(conn.currentEventSource).toBe(es2)

    // 3. Call close on the logical handle
    sse.close(conn)

    // Both underlying EventSources should end up closed (readyState === 2)
    expect(es1.readyState).toBe(2)
    expect(es2.readyState).toBe(2)
    expect(conn.closed).toBe(true)
    expect(conn.currentEventSource).toBeNull()
  })

  it('should cancel pending reconnect and not spawn new connection if closed', async () => {
    // 1. Establish SSE connection
    const conn = sse.connect(
      '/rest/events',
      [],
      () => {},
      () => {}
    )
    const instances = getInstances()
    expect(instances.length).toBe(1)
    const es1 = instances[0]

    // Simulate connection failure
    es1.readyState = 2
    if (es1.onerror) {
      es1.onerror({} as Event)
    }

    await Promise.resolve()

    // 2. Close the logical connection before the reconnect timer fires
    sse.close(conn)
    expect(conn.closed).toBe(true)

    // 3. Advance timers past the 1 second reconnect delay
    await vi.advanceTimersByTimeAsync(1000)

    // No new event source should be instantiated
    expect(instances.length).toBe(1)
  })

  it('should send the refreshed token when the polyfill reconnects on its own', () => {
    connect()
    const es1 = getInstances()[0]
    expect(es1.options.headers.Authorization).toBe('Bearer mock-token')

    auth.accessToken = 'refreshed-token'
    // The polyfill reports the lost stream while staying CONNECTING, then retries with its headers object
    es1.onerror({} as Event)

    expect(es1.options.headers.Authorization).toBe('Bearer refreshed-token')
    expect(getInstances().length).toBe(1)
  })

  it('should keep the previous token if none is available when the stream fails', () => {
    connect()
    const es1 = getInstances()[0]

    // e.g. while a token refresh is in progress
    auth.accessToken = null
    es1.onerror({} as Event)

    expect(es1.options.headers.Authorization).toBe('Bearer mock-token')
  })

  it('should drop headers a new connection would no longer send', () => {
    auth.tokenInCustomHeader = true
    connect()
    const es1 = getInstances()[0]
    expect(es1.options.headers).toEqual({ 'X-OPENHAB-TOKEN': 'mock-token' })

    auth.tokenInCustomHeader = false
    auth.accessToken = 'refreshed-token'
    es1.onerror({} as Event)

    expect(es1.options.headers).toEqual({ Authorization: 'Bearer refreshed-token' })
  })

  it('should check the credentials with the refreshed token and reconnect if they are accepted', async () => {
    // Copy the headers when sent, the object is updated in place later
    const sentHeaders: Record<string, string>[] = []
    global.fetch = vi.fn().mockImplementation(async (_path: string, init: RequestInit) => {
      sentHeaders.push({ ...(init.headers as Record<string, string>) })
      return await Promise.resolve({ status: 200 })
    })
    const conn = connect()
    const es1 = getInstances()[0]

    auth.accessToken = 'refreshed-token'
    // The polyfill closes the stream when its own retry with the expired token is rejected
    es1.readyState = 2
    es1.onerror({} as Event)
    await Promise.resolve()

    expect(global.fetch).toHaveBeenCalledWith('/rest/events', expect.objectContaining({ method: 'HEAD' }))
    expect(sentHeaders).toEqual([{ Authorization: 'Bearer refreshed-token' }])
    expect(conn.isStale()).toBe(true)

    await vi.advanceTimersByTimeAsync(1000)

    expect(getInstances().length).toBe(2)
    expect(conn.currentEventSource).toBe(getInstances()[1])
    expect(getInstances()[1].options.headers.Authorization).toBe('Bearer refreshed-token')
  })

  it('should reconnect a connection rejected during a token refresh once the new token is set', async () => {
    global.fetch = vi.fn().mockResolvedValue({ status: 401 })
    const conn = connect()
    const es1 = getInstances()[0]

    // The refresh has cleared the token, so the expired one is checked and rejected
    auth.accessToken = null
    es1.readyState = 2
    es1.onerror({} as Event)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(getInstances().length).toBe(1)
    expect(conn.isStale()).toBe(false)

    setAccessToken('refreshed-token')

    expect(getInstances().length).toBe(2)
    expect(conn.currentEventSource).toBe(getInstances()[1])
    expect(getInstances()[1].options.headers.Authorization).toBe('Bearer refreshed-token')
  })

  it('should not reconnect a rejected connection when the rejected token is set again', async () => {
    global.fetch = vi.fn().mockResolvedValue({ status: 401 })
    const conn = connect()
    const es1 = getInstances()[0]
    es1.readyState = 2
    es1.onerror({} as Event)
    await vi.advanceTimersByTimeAsync(10_000)

    // e.g. restored after a failed token refresh
    setAccessToken('mock-token')

    expect(getInstances().length).toBe(1)
    expect(conn.canRetryAuth()).toBe(false)
  })

  it('should retry if the token changes while the credentials check is pending', async () => {
    let respond: (response: { status: number }) => void = () => {}
    global.fetch = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        respond = resolve
      })
    )
    connect()
    const es1 = getInstances()[0]
    es1.readyState = 2
    es1.onerror({} as Event)

    setAccessToken('refreshed-token')
    respond({ status: 401 })
    await vi.advanceTimersByTimeAsync(1000)

    expect(getInstances().length).toBe(2)
    expect(getInstances()[1].options.headers.Authorization).toBe('Bearer refreshed-token')
  })
})
