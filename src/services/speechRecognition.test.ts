import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  checkWhisperHealth,
  transcribeWithWhisper,
  VoiceRecorder,
} from './speechRecognition'

const fetchMock = vi.fn()

afterEach(() => {
  fetchMock.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(globalThis, 'navigator')
  Reflect.deleteProperty(globalThis, 'MediaRecorder')
})

describe('Whisper adapter', () => {
  it('uploads browser audio through the shared Whisper config', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ text: '  こんにちは  ' })))
    vi.stubGlobal('fetch', fetchMock)

    await expect(transcribeWithWhisper(new Blob(['audio'], { type: 'audio/webm' }))).resolves.toBe('こんにちは')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/whisper/transcribe')
    const formData = fetchMock.mock.calls[0]?.[1]?.body as FormData
    expect(formData.get('audio')).toBeInstanceOf(File)
  })

  it('forwards an abort signal to the transcription request', async () => {
    const controller = new AbortController()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ text: 'こんにちは' })))
    vi.stubGlobal('fetch', fetchMock)

    await transcribeWithWhisper(new Blob(['audio'], { type: 'audio/webm' }), controller.signal)

    expect(fetchMock.mock.calls[0]?.[1]).toEqual(expect.objectContaining({ signal: controller.signal }))
  })

  it('maps audio extensions and discards known hallucinations', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ text: 'ありがとうございました' })))
    vi.stubGlobal('fetch', fetchMock)
    await expect(transcribeWithWhisper(new Blob(['audio'], { type: 'audio/ogg' }))).resolves.toBe('')
    expect((fetchMock.mock.calls[0]?.[1]?.body as FormData).get('audio')).toBeInstanceOf(File)

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ text: 'thank you for watching' })))
    await expect(transcribeWithWhisper(new Blob(['audio'], { type: 'audio/mp4' }))).resolves.toBe('')

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ text: 'plain text' })))
    await expect(transcribeWithWhisper(new Blob(['audio'], { type: 'audio/wav' }))).resolves.toBe('plain text')
  })

  it('surfaces Whisper failures and health metadata', async () => {
    fetchMock.mockResolvedValueOnce(new Response('bad', { status: 413 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(transcribeWithWhisper(new Blob(['audio'], { type: 'audio/webm' }))).rejects.toThrow('Whisper error: 413')

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      backend: 'auto',
      resolved_backend: 'faster-whisper',
      model: 'small',
    })))
    await expect(checkWhisperHealth()).resolves.toEqual({
      connected: true,
      backend: 'auto',
      resolvedBackend: 'faster-whisper',
      model: 'small',
    })

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ backend: 'mlx-whisper' })))
    await expect(checkWhisperHealth()).resolves.toEqual({
      connected: true,
      backend: 'mlx-whisper',
      resolvedBackend: 'mlx-whisper',
      model: '',
    })

    fetchMock.mockResolvedValueOnce(new Response('down', { status: 503 }))
    await expect(checkWhisperHealth()).resolves.toEqual({
      connected: false,
      backend: 'unknown',
      resolvedBackend: 'unknown',
      model: '',
    })

    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await expect(checkWhisperHealth()).resolves.toEqual({
      connected: false,
      backend: 'unknown',
      resolvedBackend: 'unknown',
      model: '',
    })
  })

  it('records and stops media input with a deterministic recorder stub', async () => {
    const tracks = [{ stop: vi.fn() }]
    const stream = { getTracks: () => tracks }
    class FakeMediaRecorder {
      static isTypeSupported(type: string): boolean {
        return type === 'audio/ogg'
      }
      state = 'inactive'
      ondataavailable: ((event: BlobEvent) => void) | null = null
      onstop: (() => void) | null = null
      constructor() {}
      start(): void {
        this.state = 'recording'
        this.ondataavailable?.({ data: new Blob(['chunk'], { type: 'audio/ogg' }) } as BlobEvent)
      }
      stop(): void {
        this.state = 'inactive'
        this.onstop?.()
      }
    }
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } },
    })
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder as unknown as typeof MediaRecorder)

    const recorder = new VoiceRecorder()
    await expect(recorder.stop()).resolves.toBeNull()
    await recorder.start()
    expect(recorder.isActive()).toBe(true)
    const blob = await recorder.stop()
    expect(blob?.type).toBe('audio/ogg')
    expect(tracks[0]?.stop).toHaveBeenCalledTimes(1)
    expect(recorder.isActive()).toBe(false)
  })
})
