import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkVoicevoxHealth, synthesizeVoice } from './voicevox'

const fetchMock = vi.fn()

afterEach(() => {
  fetchMock.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('VOICEVOX adapter', () => {
  it('runs audio query and synthesis through the browser proxy', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ speedScale: 1 })))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])))
    vi.stubGlobal('fetch', fetchMock)

    const audio = await synthesizeVoice('こんにちは', 3)

    expect(new Uint8Array(audio)).toEqual(new Uint8Array([1, 2, 3]))
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/voicevox/audio_query?text=%E3%81%93%E3%82%93%E3%81%AB%E3%81%A1%E3%81%AF&speaker=3')
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/voicevox/synthesis?speaker=3&enable_interrogative_upspeak=true')
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      speedScale: 1.1,
      intonationScale: 1.3,
      pitchScale: 0.05,
    })
  })

  it('forwards an abort signal to both synthesis requests', async () => {
    const controller = new AbortController()
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ speedScale: 1 })))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])))
    vi.stubGlobal('fetch', fetchMock)

    await synthesizeVoice('こんにちは', 3, controller.signal)

    expect(fetchMock.mock.calls[0]?.[1]).toEqual(expect.objectContaining({ signal: controller.signal }))
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(expect.objectContaining({ signal: controller.signal }))
  })

  it('surfaces audio query and synthesis errors', async () => {
    fetchMock.mockResolvedValueOnce(new Response('bad query', { status: 400 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(synthesizeVoice('text')).rejects.toThrow('VOICEVOX audio_query error: 400')

    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ speedScale: 1 })))
      .mockResolvedValueOnce(new Response('bad synthesis', { status: 500 }))
    await expect(synthesizeVoice('text')).rejects.toThrow('VOICEVOX synthesis error: 500')
  })

  it('reports health for both available and unavailable services', async () => {
    fetchMock.mockResolvedValueOnce(new Response('0.14.0'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(checkVoicevoxHealth()).resolves.toBe(true)

    fetchMock.mockResolvedValueOnce(new Response('down', { status: 503 }))
    await expect(checkVoicevoxHealth()).resolves.toBe(false)

    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await expect(checkVoicevoxHealth()).resolves.toBe(false)
  })
})
