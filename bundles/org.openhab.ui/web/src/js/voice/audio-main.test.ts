import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AudioMain } from './audio-main'
import { WakeWordWorkerInCmd, WorkerInCmd, WorkerOutCmd } from './types'

/** Records the commands the main thread posts to the audio worker. */
class FakeWorker {
  static posted: WorkerInCmd[] = []

  postMessage(message: { cmd: WorkerInCmd }) {
    FakeWorker.posted.push(message.cmd)
  }
}

/** The private parts of {@link AudioMain} the tests drive. */
interface AudioMainInternals {
  audioContext: unknown
  audioSource: unknown
  wakeWordWorker: unknown
  handleSuspendOnHidden: () => void
  handleWorkerMessage: (command: WorkerOutCmd, data: object) => void
}

describe('AudioMain replaced connection', () => {
  let main: AudioMain
  let internals: AudioMainInternals
  let notices: string[]

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('Worker', FakeWorker)
    FakeWorker.posted = []
    notices = []
    main = new AudioMain('http://localhost', () => null, {
      onNotice: (message) => notices.push(message),
      onRunningChange: () => {}
    })
    internals = main as unknown as AudioMainInternals
    internals.audioContext = { state: 'running', resume: async () => {}, suspend: async () => {} }
    internals.audioSource = { isSuspended: () => false, stop: () => {} }
    internals.handleWorkerMessage(WorkerOutCmd.INITIALIZED, {})
    internals.handleWorkerMessage(WorkerOutCmd.OFFLINE, { replaced: true })
    FakeWorker.posted = []
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('tells the user the dialog was opened elsewhere', () => {
    expect(notices).toEqual(['replaced'])
  })

  it('takes the dialog back on a tap and starts it once connected', () => {
    main.sendSpot()
    expect(FakeWorker.posted).toEqual([WorkerInCmd.RESUME])
    internals.handleWorkerMessage(WorkerOutCmd.INITIALIZED, {})
    expect(FakeWorker.posted).toEqual([WorkerInCmd.RESUME, WorkerInCmd.ON_SPOT])
  })

  it('waits for the wake word after taking the dialog back', () => {
    internals.wakeWordWorker = { postMessage: () => {} }
    main.sendSpot()
    internals.handleWorkerMessage(WorkerOutCmd.INITIALIZED, {})
    expect(FakeWorker.posted).toEqual([WorkerInCmd.RESUME])
  })

  it('does not start the dialog when it connects only after a failed attempt', () => {
    main.sendSpot()
    internals.handleWorkerMessage(WorkerOutCmd.OFFLINE, {})
    internals.handleWorkerMessage(WorkerOutCmd.INITIALIZED, {})
    expect(FakeWorker.posted).toEqual([WorkerInCmd.RESUME])
  })

  it('pauses the wake word while replaced', () => {
    const wakeWord: string[] = []
    internals.wakeWordWorker = { postMessage: (message: { cmd: string }) => wakeWord.push(message.cmd) }
    main.sendSpot()
    internals.handleWorkerMessage(WorkerOutCmd.INITIALIZED, {})
    wakeWord.length = 0
    internals.handleWorkerMessage(WorkerOutCmd.OFFLINE, { replaced: true })
    main.sendSpot()
    internals.handleWorkerMessage(WorkerOutCmd.INITIALIZED, {})
    expect(wakeWord).toEqual([WakeWordWorkerInCmd.PAUSE, WakeWordWorkerInCmd.RESUME])
  })

  it('does not take the dialog back when the page becomes visible', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    internals.handleSuspendOnHidden()
    expect(FakeWorker.posted).toEqual([])
  })

  it('resumes when the page becomes visible once connected again', () => {
    main.sendSpot()
    internals.handleWorkerMessage(WorkerOutCmd.INITIALIZED, {})
    internals.handleWorkerMessage(WorkerOutCmd.OFFLINE, {})
    FakeWorker.posted = []
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    internals.handleSuspendOnHidden()
    expect(FakeWorker.posted).toEqual([WorkerInCmd.RESUME])
  })
})

describe('AudioMain speaker lock', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'locks')
  })

  it('tells the user on every tap while another tab has the dialog', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    // another tab holds the lock and never releases it
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        query: vi.fn().mockResolvedValue({ held: [{ name: 'openhab.ui:dialog.ui-1' }] }),
        request: vi.fn().mockReturnValue(new Promise(() => {}))
      }
    })
    const notices: string[] = []
    const main = new AudioMain('http://localhost', () => null, {
      onNotice: (message) => notices.push(message),
      onRunningChange: () => {}
    })
    ;(main as unknown as AudioMainInternals).audioContext = { resume: async () => {} }

    void main.initialize('ui-1')
    await vi.waitFor(() => expect(notices).toHaveLength(1))
    void main.initialize('ui-1')
    expect(notices).toEqual(['inUse', 'inUse'])
  })
})
