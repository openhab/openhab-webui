import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const options = {
  dialogEnabled: true,
  dialogConnectOnWindowEvent: true,
  dialogTriggerOnConnect: false,
  dialogIdentifier: 'ui-1-2',
  dialogListeningItem: '',
  dialogLocationItem: '',
  dialogWakeWord: '',
  dialogWakeWordUrl: ''
}
const host = { info: null as { autoplay?: boolean } | null }
const wakeWord = { config: undefined as { manifestUrl: string } | undefined }
const server = { up: true }

/** The audio side as far as useDialog sees it: initialize() turns it on, as the server would. */
class FakeAudioMain {
  static last: FakeAudioMain
  initialized = false
  running = false
  spots = 0
  initialize = vi.fn(() => {
    if (server.up) this.connect()
  })
  connect() {
    this.initialized = true
    this.running = true
    this.callbacks.onRunningChange(this)
  }
  constructor(
    _url: string,
    _token: unknown,
    private callbacks: { onRunningChange: (io: FakeAudioMain) => void }
  ) {
    FakeAudioMain.last = this
  }
  isInitialized() {
    return this.initialized
  }
  isRunning() {
    return this.running
  }
  sendSpot() {
    this.spots++
  }
}

vi.mock('@/js/voice/audio-main', () => ({ AudioMain: FakeAudioMain }))
vi.mock('@/js/stores/useUIOptionsStore', () => ({ useUIOptionsStore: () => options }))
vi.mock('@/js/stores/useRuntimeStore', () => ({ useRuntimeStore: () => ({}) }))
vi.mock('@/js/host-bridge/bridge', () => ({ hostInfo: () => host.info }))
vi.mock('@/js/openhab/auth', () => ({ getAccessToken: () => '' }))
vi.mock('@/js/voice/wakeword/wake-words', () => ({ wakeWordConfig: () => wakeWord.config }))

const { useDialog } = await import('./useDialog')

async function started() {
  ;(FakeAudioMain as { last?: FakeAudioMain }).last = undefined
  const dialog = useDialog()
  dialog.startAudioWebSocket()
  await vi.waitFor(() => expect(FakeAudioMain.last).toBeDefined())
  return { dialog, audio: FakeAudioMain.last }
}

describe('useDialog', () => {
  beforeEach(() => {
    host.info = null
    wakeWord.config = undefined
    server.up = true
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('waits for a touch in the page before it starts', async () => {
    const { audio } = await started()
    expect(audio.initialize).not.toHaveBeenCalled()
    document.body.dispatchEvent(new Event('keydown'))
    expect(audio.initialize).toHaveBeenCalled()
    expect(audio.spots).toBe(0)
  })

  it('starts at once in an app that allows audio without a touch', async () => {
    host.info = { autoplay: true }
    const { audio } = await started()
    expect(audio.initialize).toHaveBeenCalled()
    expect(audio.spots).toBe(0)
  })

  it('starts listening after connecting when tapped while offline', async () => {
    const { dialog, audio } = await started()
    dialog.triggerDialog()
    expect(audio.initialize).toHaveBeenCalled()
    expect(audio.spots).toBe(1)
  })

  it('starts listening when the connection comes soon after the tap, not minutes later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    server.up = false
    const { dialog, audio } = await started()
    dialog.triggerDialog()
    vi.setSystemTime(Date.now() + 5000)
    audio.connect()
    expect(audio.spots).toBe(1)

    const late = await started()
    late.dialog.triggerDialog()
    vi.setSystemTime(Date.now() + 60000)
    late.audio.connect()
    expect(late.audio.spots).toBe(0)
  })

  it('only connects when tapped while offline with a wake word', async () => {
    wakeWord.config = { manifestUrl: 'hey.json' }
    const { dialog, audio } = await started()
    dialog.triggerDialog()
    expect(audio.initialize).toHaveBeenCalled()
    expect(audio.spots).toBe(0)
  })
})
