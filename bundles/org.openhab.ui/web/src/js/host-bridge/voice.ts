import { watch } from 'vue'
import { f7 } from 'framework7-vue'
import type { Composer } from 'vue-i18n'
import { i18n } from '@/js/i18n'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { voiceIcon } from '@/js/voice/voice-icon'
import { hasSaidHello, send } from './bridge'
import type { HostNavbarAction } from './navbar'
import type { Framework7Events } from '@/types/framework7-extensions'

const LEVEL_INTERVAL = 66

/** The voice button for the app's bar, like voice-button.vue. Null while the voice dialog is off. */
export function voiceAction(): HostNavbarAction | null {
  const runtime = useRuntimeStore()
  const state = runtime.voiceState
  if (!state) return null
  return {
    id: 'voice',
    label: (i18n.global as Composer).t('home.triggerVoice'),
    icon: { name: 'f7:' + voiceIcon(state) },
    voice: { state, wakeWord: runtime.voiceListeningForWakeWord },
    run: () => f7.emit('triggerDialog' as Framework7Events)
  }
}

/**
 * Sends voice.level while the voice dialog is listening or speaking. The level changes every
 * frame; the app gets it at most 15 times a second.
 */
export function sendVoiceLevel() {
  const runtime = useRuntimeStore()
  let timer: ReturnType<typeof setInterval> | undefined
  let sent = -1
  watch(
    () => runtime.voiceState,
    (state) => {
      clearInterval(timer)
      timer = undefined
      sent = -1
      if (state !== 'listening' && state !== 'speaking') return
      timer = setInterval(() => {
        const level = Math.round(runtime.voiceLevel * 100) / 100
        if (level === sent || !hasSaidHello()) return
        sent = level
        send('voice.level', { level })
      }, LEVEL_INTERVAL)
    },
    { immediate: true }
  )
}
