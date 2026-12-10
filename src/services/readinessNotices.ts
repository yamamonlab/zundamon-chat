import type { ReadinessNotice } from '../components/ReadinessPanel'

export type MicrophoneRecoveryContext = 'manual' | 'realtime'

export function createMicrophonePermissionNotice(context: MicrophoneRecoveryContext): ReadinessNotice {
  return {
    tone: 'warning',
    title: 'マイク権限が必要です',
    message: context === 'manual'
      ? 'ブラウザの権限設定でマイクを許可してから、もう一度マイク入力を開始してください。'
      : 'ブラウザの権限設定でマイクを許可してから、もう一度音声会話を開始してください。',
  }
}
