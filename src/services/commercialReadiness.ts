import type { ServiceStatus } from '../types'

export type ReadinessLevel = 'ready' | 'degraded' | 'blocked'
export type ReadinessAction = 'start-realtime' | 'continue-text' | 'fix-ollama'
export type ReadinessService = 'ollama' | 'whisper' | 'voicevox' | 'microphone'

export interface ReadinessIssue {
  service: ReadinessService
  title: string
  impact: string
  recovery: string
  severity: 'required' | 'optional'
}

export interface CommercialReadinessInput {
  ollama: ServiceStatus['ollama']
  voicevox: ServiceStatus['voicevox']
  whisperConnected: boolean
  mediaRecorderSupported: boolean
  isTauri?: boolean
  selectedModelInstalled?: boolean
}

export interface CommercialReadiness {
  level: ReadinessLevel
  summary: string
  canTextChat: boolean
  canVoiceChat: boolean
  canVoiceOutput: boolean
  primaryAction: ReadinessAction
  issues: ReadinessIssue[]
}

export function deriveCommercialReadiness(input: CommercialReadinessInput): CommercialReadiness {
  const issues: ReadinessIssue[] = []
  const modelMissing = input.ollama === 'connected' && input.selectedModelInstalled === false

  if (modelMissing) {
    issues.push({
      service: 'ollama', title: '使用モデルが未取得', impact: 'Ollamaには接続済みですが、このモデルでは応答を生成できません。',
      recovery: '設定で取得済みモデルを選ぶか、表示されたモデルを ollama pull で取得してください。', severity: 'required',
    })
  }

  if (input.ollama !== 'connected') {
    issues.push({
      service: 'ollama',
      title: 'Ollamaが未接続',
      impact: 'AI応答を生成できません。',
      recovery: input.isTauri
        ? 'Tauriでは既存のOllamaアプリまたはdaemonを終了し、`make ollama-tauri` を別ターミナルで実行してください。'
        : 'Ollamaを起動し、必要なモデルを取得してください。',
      severity: 'required',
    })
  }

  if (!input.mediaRecorderSupported) {
    issues.push({
      service: 'microphone',
      title: 'ブラウザのマイク録音に未対応',
      impact: '音声入力は使えませんが、テキスト相談は利用できます。',
      recovery: 'ChromeなどMediaRecorder対応ブラウザ、またはTauriアプリで開いてください。',
      severity: 'optional',
    })
  }

  if (!input.whisperConnected) {
    issues.push({
      service: 'whisper',
      title: 'Whisperが未接続',
      impact: '音声の文字起こしができません。',
      recovery: input.isTauri
        ? 'Tauriでは外部バックエンドを `make whisper` で起動してください。'
        : 'バックエンドを `make whisper` または `make dev-all` で起動してください。',
      severity: 'optional',
    })
  }

  if (input.voicevox !== 'connected') {
    issues.push({
      service: 'voicevox',
      title: 'VOICEVOXが未接続',
      impact: 'ずんだもんの音声発話は停止し、テキスト応答だけで動きます。',
      recovery: 'VOICEVOX Engineを起動してください。急ぐ場合はこのままテキストモードで続行できます。',
      severity: 'optional',
    })
  }

  const canTextChat = input.ollama === 'connected' && !modelMissing
  const canVoiceChat = canTextChat && input.mediaRecorderSupported && input.whisperConnected
  const canVoiceOutput = canTextChat && input.voicevox === 'connected'

  if (!canTextChat) {
    return {
      level: 'blocked',
      summary: modelMissing ? '使用するモデルの準備が必要です。' : 'AI応答に必要なOllamaが未接続です。',
      canTextChat,
      canVoiceChat: false,
      canVoiceOutput: false,
      primaryAction: 'fix-ollama',
      issues,
    }
  }

  if (!canVoiceChat || input.voicevox !== 'connected') {
    return {
      level: 'degraded',
      summary: 'テキスト相談は利用できます。一部の音声機能は準備待ちです。',
      canTextChat,
      canVoiceChat,
      canVoiceOutput,
      primaryAction: 'continue-text',
      issues,
    }
  }

  return {
    level: 'ready',
    summary: 'ローカル音声会話の準備ができています。',
    canTextChat,
    canVoiceChat,
    canVoiceOutput,
    primaryAction: 'start-realtime',
    issues,
  }
}
