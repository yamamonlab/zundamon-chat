import { describe, expect, it } from 'vitest'
import { deriveCommercialReadiness } from './commercialReadiness'

describe('deriveCommercialReadiness', () => {
  it('distinguishes a missing model from a disconnected Ollama service', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected', voicevox: 'connected', whisperConnected: true,
      mediaRecorderSupported: true, selectedModelInstalled: false,
    })
    expect(readiness.canTextChat).toBe(false)
    expect(readiness.issues[0]?.title).toBe('使用モデルが未取得')
    expect(readiness.summary).toContain('モデル')
  })
  it('marks the full local voice stack as ready', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected',
      voicevox: 'connected',
      whisperConnected: true,
      mediaRecorderSupported: true,
    })

    expect(readiness.level).toBe('ready')
    expect(readiness.canTextChat).toBe(true)
    expect(readiness.canVoiceChat).toBe(true)
    expect(readiness.canVoiceOutput).toBe(true)
    expect(readiness.primaryAction).toBe('start-realtime')
    expect(readiness.issues).toHaveLength(0)
  })

  it('keeps text chat available when voice services are missing', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected',
      voicevox: 'disconnected',
      whisperConnected: false,
      mediaRecorderSupported: true,
    })

    expect(readiness.level).toBe('degraded')
    expect(readiness.canTextChat).toBe(true)
    expect(readiness.canVoiceChat).toBe(false)
    expect(readiness.canVoiceOutput).toBe(false)
    expect(readiness.primaryAction).toBe('continue-text')
    expect(readiness.issues.map((issue) => issue.service)).toEqual(['whisper', 'voicevox'])
  })

  it('blocks chat when Ollama is unavailable', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'disconnected',
      voicevox: 'connected',
      whisperConnected: true,
      mediaRecorderSupported: true,
    })

    expect(readiness.level).toBe('blocked')
    expect(readiness.canTextChat).toBe(false)
    expect(readiness.canVoiceChat).toBe(false)
    expect(readiness.canVoiceOutput).toBe(false)
    expect(readiness.primaryAction).toBe('fix-ollama')
    expect(readiness.issues[0]?.service).toBe('ollama')
  })

  it('gives Tauri users the explicit Ollama CORS startup contract', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'disconnected',
      voicevox: 'connected',
      whisperConnected: true,
      mediaRecorderSupported: true,
      isTauri: true,
    })

    expect(readiness.issues[0]?.recovery).toContain('make ollama-tauri')
    expect(readiness.issues[0]?.recovery).toContain('終了')
  })

  it('keeps release Whisper guidance Tauri-specific', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected',
      voicevox: 'connected',
      whisperConnected: false,
      mediaRecorderSupported: true,
      isTauri: true,
    })

    const recovery = readiness.issues.find((issue) => issue.service === 'whisper')?.recovery
    expect(recovery).toContain('make whisper')
    expect(recovery).not.toContain('make dev-all')
  })

  it('reports browser microphone support separately from Whisper', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected',
      voicevox: 'connected',
      whisperConnected: true,
      mediaRecorderSupported: false,
    })

    expect(readiness.level).toBe('degraded')
    expect(readiness.canTextChat).toBe(true)
    expect(readiness.canVoiceChat).toBe(false)
    expect(readiness.issues[0]?.service).toBe('microphone')
  })

  it('keeps voice output available when only Whisper is missing', () => {
    const readiness = deriveCommercialReadiness({
      ollama: 'connected',
      voicevox: 'connected',
      whisperConnected: false,
      mediaRecorderSupported: true,
    })

    expect(readiness.level).toBe('degraded')
    expect(readiness.canTextChat).toBe(true)
    expect(readiness.canVoiceChat).toBe(false)
    expect(readiness.canVoiceOutput).toBe(true)
    expect(readiness.issues.map((issue) => issue.service)).toEqual(['whisper'])
  })
})
