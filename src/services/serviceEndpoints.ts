export type RuntimeSurface = 'browser' | 'tauri'
export type LocalService = 'ollama' | 'voicevox' | 'whisper'

const SERVICE_ENDPOINTS: Record<LocalService, { browser: string; tauri: string }> = {
  ollama: { browser: '/api/ollama', tauri: 'http://127.0.0.1:11434' },
  voicevox: { browser: '/api/voicevox', tauri: 'http://127.0.0.1:50021' },
  whisper: { browser: '/api/whisper', tauri: 'http://127.0.0.1:5100' },
}

export const WHISPER_CONFIG = {
  service: 'whisper' as const,
  transcribePath: '/transcribe',
  healthPath: '/health',
}

export function detectRuntimeSurface(): RuntimeSurface {
  if (typeof window === 'undefined') return 'browser'
  if (window.location.protocol === 'tauri:' || window.location.hostname === 'tauri.localhost') {
    return 'tauri'
  }
  if ('__TAURI_INTERNALS__' in window) return 'tauri'
  return 'browser'
}

export function resolveServiceBase(
  service: LocalService,
  surface: RuntimeSurface = detectRuntimeSurface(),
): string {
  return SERVICE_ENDPOINTS[service][surface]
}
