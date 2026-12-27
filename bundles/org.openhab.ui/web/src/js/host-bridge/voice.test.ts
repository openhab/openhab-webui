import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive } from 'vue'
import type { VoiceState } from '@/js/voice/types'

const runtime = reactive({ voiceState: null as VoiceState | null, voiceListeningForWakeWord: false, voiceLevel: 0 })
const emit = vi.fn()

vi.mock('framework7-vue', () => ({ f7: { emit: (...args: unknown[]) => emit(...args) } }))
vi.mock('@/js/i18n', () => ({ i18n: { global: { t: (key: string) => key } } }))
vi.mock('@/js/stores/useRuntimeStore', () => ({ useRuntimeStore: () => runtime }))

const { installHostBridge, resetHostBridge, sayHello } = await import('./bridge')
const { sendVoiceLevel, voiceAction } = await import('./voice')

function fakeHost() {
  const posted: any[] = []
  const port = {
    info: { protocol: 1, platform: 'ios', appVersion: '1', features: ['navbar'] },
    onmessage: null,
    postMessage: (json: string) => posted.push(JSON.parse(json))
  }
  installHostBridge({ OHBridge: port } as unknown as Window)
  sayHello()
  return () => posted.filter((m) => m.type === 'voice.level').map((m) => m.payload.level)
}

describe('voice button', () => {
  beforeEach(() => {
    Object.assign(runtime, { voiceState: null, voiceListeningForWakeWord: false, voiceLevel: 0 })
    emit.mockClear()
  })
  afterEach(() => {
    resetHostBridge()
    vi.useRealTimers()
  })

  it('is left out while the voice dialog is off', () => {
    expect(voiceAction()).toBeNull()
  })

  it('carries the state and the icon for it, and starts the dialog', () => {
    Object.assign(runtime, { voiceState: 'idle', voiceListeningForWakeWord: true })
    const action = voiceAction()!
    expect(action).toMatchObject({
      id: 'voice',
      label: 'home.triggerVoice',
      icon: { name: 'f7:mic_circle' },
      voice: { state: 'idle', wakeWord: true }
    })
    action.run()
    expect(emit).toHaveBeenCalledWith('triggerDialog')

    runtime.voiceState = 'speaking'
    expect(voiceAction()).toMatchObject({ icon: { name: 'f7:speaker_2_fill' }, voice: { state: 'speaking' } })
  })

  it('sends the level only while listening or speaking, and only when it changes', async () => {
    vi.useFakeTimers()
    const levels = fakeHost()
    const scope = effectScope()
    scope.run(sendVoiceLevel)

    runtime.voiceState = 'idle'
    await nextTick()
    runtime.voiceLevel = 0.5
    vi.advanceTimersByTime(200)
    expect(levels()).toEqual([])

    runtime.voiceState = 'listening'
    await nextTick()
    vi.advanceTimersByTime(66)
    runtime.voiceLevel = 0.501
    vi.advanceTimersByTime(66)
    runtime.voiceLevel = 0.8
    vi.advanceTimersByTime(66)
    expect(levels()).toEqual([0.5, 0.8])

    runtime.voiceState = 'thinking'
    await nextTick()
    runtime.voiceLevel = 0.2
    vi.advanceTimersByTime(200)
    expect(levels()).toEqual([0.5, 0.8])
    scope.stop()
  })
})
