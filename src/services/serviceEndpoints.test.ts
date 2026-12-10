import { afterEach, describe, expect, it } from 'vitest'
import {
  detectRuntimeSurface,
  resolveServiceBase,
  WHISPER_CONFIG,
} from './serviceEndpoints'

describe('local service endpoint resolver', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'window')
  })

  it('keeps browser traffic on the Vite API proxy', () => {
    expect(resolveServiceBase('ollama', 'browser')).toBe('/api/ollama')
    expect(resolveServiceBase('voicevox', 'browser')).toBe('/api/voicevox')
    expect(resolveServiceBase('whisper', 'browser')).toBe('/api/whisper')
  })

  it('uses loopback services for the Tauri desktop surface', () => {
    expect(resolveServiceBase('ollama', 'tauri')).toBe('http://127.0.0.1:11434')
    expect(resolveServiceBase('voicevox', 'tauri')).toBe('http://127.0.0.1:50021')
    expect(resolveServiceBase('whisper', 'tauri')).toBe('http://127.0.0.1:5100')
  })

  it('shares Whisper host configuration between health and transcription', () => {
    expect(WHISPER_CONFIG.transcribePath).toBe('/transcribe')
    expect(WHISPER_CONFIG.healthPath).toBe('/health')
  })

  it('detects a Tauri localhost window without relying on dev mode', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { location: { hostname: 'tauri.localhost', protocol: 'http:' } },
    })

    expect(detectRuntimeSurface()).toBe('tauri')
  })

  it('detects the browser surface by default', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { location: { hostname: '127.0.0.1', protocol: 'http:' } },
    })

    expect(detectRuntimeSurface()).toBe('browser')
  })

  it('detects Tauri internals when the window host is not tauri.localhost', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        location: { hostname: 'localhost', protocol: 'http:' },
        __TAURI_INTERNALS__: {},
      },
    })

    expect(detectRuntimeSurface()).toBe('tauri')
    expect(resolveServiceBase('ollama')).toBe('http://127.0.0.1:11434')
  })
})
