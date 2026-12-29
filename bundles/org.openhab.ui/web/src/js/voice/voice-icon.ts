import type { VoiceState } from './types'

/** The f7 icon of the voice button in each state. */
export function voiceIcon(state: VoiceState | null): string {
  switch (state) {
    case 'offline':
      return 'mic_slash_fill'
    case 'triggered':
    case 'listening':
      return 'mic_circle_fill'
    case 'speaking':
      return 'speaker_2_fill'
    default:
      return 'mic_circle'
  }
}
