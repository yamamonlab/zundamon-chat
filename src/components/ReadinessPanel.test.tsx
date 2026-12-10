import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ReadinessPanel } from './ReadinessPanel'
import { deriveCommercialReadiness } from '../services/commercialReadiness'
import { createMicrophonePermissionNotice } from '../services/readinessNotices'

describe('ReadinessPanel', () => {
  it('renders degraded mode issues with recovery guidance', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected',
      voicevox: 'disconnected',
      whisperConnected: false,
      mediaRecorderSupported: true,
    })

    const html = renderToStaticMarkup(
      <ReadinessPanel readiness={readiness} onStartRealtime={async () => {}} />,
    )

    expect(html).toContain('TEXT MODE')
    expect(html).toContain('Whisperが未接続')
    expect(html).toContain('VOICEVOXが未接続')
    expect(html).toContain('テキストで続行')
    expect(html).toContain('make whisper')
  })

  it('renders a Tauri-only Whisper start action', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected',
      voicevox: 'connected',
      whisperConnected: false,
      mediaRecorderSupported: true,
    })

    const html = renderToStaticMarkup(
      <ReadinessPanel
        readiness={readiness}
        isTauri
        onStartRealtime={async () => {}}
        onStartWhisper={async () => {}}
      />,
    )

    expect(html).toContain('Whisperを起動')
    expect(html).not.toContain('readiness-panel__command')
  })

  it('shows the Tauri Ollama CORS launch contract when Ollama is missing', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'disconnected',
      voicevox: 'connected',
      whisperConnected: true,
      mediaRecorderSupported: true,
      isTauri: true,
    })

    const html = renderToStaticMarkup(
      <ReadinessPanel readiness={readiness} onStartRealtime={async () => {}} />,
    )

    expect(html).toContain('make ollama-tauri')
  })

  it('renders inline recovery notice for microphone permission failure', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected',
      voicevox: 'connected',
      whisperConnected: true,
      mediaRecorderSupported: true,
    })

    const html = renderToStaticMarkup(
      <ReadinessPanel
        readiness={readiness}
        notice={createMicrophonePermissionNotice('manual')}
        onStartRealtime={async () => {}}
      />,
    )

    expect(html).toContain('マイク権限が必要です')
    expect(html).toContain('もう一度マイク入力を開始してください。')
  })
})
