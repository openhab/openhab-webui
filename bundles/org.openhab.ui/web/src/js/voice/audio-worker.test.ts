import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AudioWorker from './audio-worker'
import { WorkerInCmd, WorkerOutCmd } from './types'

/** Records the sockets the worker opens, and lets a test open and close them as the server would. */
class FakeWebSocket {
  static opened: FakeWebSocket[] = []
  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSING = 2
  readonly CLOSED = 3
  readyState = this.CONNECTING
  private readonly listeners = new Map<string, (ev: unknown) => void>()

  constructor() {
    FakeWebSocket.opened.push(this)
  }

  addEventListener(type: string, listener: (ev: unknown) => void) {
    this.listeners.set(type, listener)
  }

  send() {}

  close() {
    this.readyState = this.CLOSING
  }

  openFromServer() {
    this.readyState = this.OPEN
    this.listeners.get('open')?.({})
  }

  closeFromServer(code: number) {
    this.readyState = this.CLOSED
    this.listeners.get('close')?.({ code })
  }
}

describe('AudioWorker connection', () => {
  let messages: { cmd: WorkerOutCmd; replaced?: boolean }[]
  let worker: AudioWorker

  const command = async (cmd: WorkerInCmd) => worker.onMainThreadCommand({ origin: '', data: { cmd } } as MessageEvent)

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('WebSocket', FakeWebSocket)
    FakeWebSocket.opened = []
    messages = []
    worker = new AudioWorker((message: { cmd: WorkerOutCmd; replaced?: boolean }) => messages.push(message))
    ;(worker as unknown as { reconnect: boolean }).reconnect = true
    worker.connectWebSocket()
    FakeWebSocket.opened[0].openFromServer()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('reconnects after the connection drops', () => {
    FakeWebSocket.opened[0].closeFromServer(1006)
    vi.advanceTimersByTime(5000)
    expect(messages).toContainEqual({ cmd: WorkerOutCmd.OFFLINE, replaced: false })
    expect(FakeWebSocket.opened).toHaveLength(2)
  })

  it('stays offline when a newer connection with the same id replaced it', () => {
    FakeWebSocket.opened[0].closeFromServer(4000)
    vi.advanceTimersByTime(5000)
    expect(messages).toContainEqual({ cmd: WorkerOutCmd.OFFLINE, replaced: true })
    expect(FakeWebSocket.opened).toHaveLength(1)
  })

  it('does not open a second connection while connected', async () => {
    await command(WorkerInCmd.RESUME)
    expect(FakeWebSocket.opened).toHaveLength(1)
  })

  it('ignores the close of a connection it gave up after a quick suspend and resume', async () => {
    await command(WorkerInCmd.SUSPEND)
    await command(WorkerInCmd.RESUME)
    expect(FakeWebSocket.opened).toHaveLength(2)
    FakeWebSocket.opened[1].openFromServer()

    FakeWebSocket.opened[0].closeFromServer(4000)
    vi.advanceTimersByTime(5000)
    expect(messages).toEqual([{ cmd: WorkerOutCmd.OFFLINE, replaced: false }])
    expect(FakeWebSocket.opened).toHaveLength(2)

    // the new connection is still the current one, so its drop reconnects
    FakeWebSocket.opened[1].closeFromServer(1006)
    vi.advanceTimersByTime(5000)
    expect(FakeWebSocket.opened).toHaveLength(3)
  })
})
