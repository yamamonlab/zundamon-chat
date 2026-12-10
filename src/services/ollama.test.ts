import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkOllamaHealth, getOllamaModelTags, streamChat } from './ollama'

const fetchMock = vi.fn()

afterEach(() => {
  fetchMock.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Ollama adapter', () => {
  it('explicitly disables thinking by default for responsive conversation', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"done":true}\n'))
    vi.stubGlobal('fetch', fetchMock)

    for await (const chunk of streamChat([], 'system prompt', 'gemma4:12b-mlx')) {
      void chunk
    }

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(String(request.body))).toMatchObject({
      model: 'gemma4:12b-mlx', stream: true, think: false,
    })
  })

  it('never emits private thinking chunks as spoken response content', async () => {
    fetchMock.mockResolvedValueOnce(new Response([
      JSON.stringify({ message: { thinking: 'Internal reasoning only', content: '' } }),
      JSON.stringify({ message: { content: 'お疲れ様なのだ。' } }),
      JSON.stringify({ done: true }),
    ].join('\n') + '\n'))
    vi.stubGlobal('fetch', fetchMock)

    const chunks: string[] = []
    for await (const chunk of streamChat([], 'system prompt')) chunks.push(chunk)

    expect(chunks).toEqual(['お疲れ様なのだ。'])
  })

  it('loads model tags through the browser proxy', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ models: [{ name: 'gemma4:e2b-it-qat' }] }), {
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(getOllamaModelTags()).resolves.toEqual(['gemma4:e2b-it-qat'])
    expect(fetchMock).toHaveBeenCalledWith('/api/ollama/api/tags', expect.objectContaining({ signal: expect.any(AbortSignal) }))
  })

  it('surfaces model tag errors and reports health failure', async () => {
    fetchMock.mockResolvedValue(new Response('down', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(getOllamaModelTags()).rejects.toThrow('Ollama tags error: 503')
    await expect(checkOllamaHealth()).resolves.toBe(false)
  })

  it('streams newline-delimited chat chunks and ignores malformed lines', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"message":{"content":"hel'))
        controller.enqueue(new TextEncoder().encode('lo"}}\nnot-json\n{"message":{"content":" world"}}\n{"done":true}\n'))
        controller.close()
      },
    })
    fetchMock.mockResolvedValueOnce(new Response(stream))
    vi.stubGlobal('fetch', fetchMock)

    const chunks: string[] = []
    for await (const chunk of streamChat([], 'system prompt', 'custom:model')) {
      chunks.push(chunk)
    }

    expect(chunks).toEqual(['hello', ' world'])
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/ollama/api/chat',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('custom:model'),
      }),
    )
  })

  it('forwards an abort signal to the streaming request', async () => {
    const controller = new AbortController()
    fetchMock.mockResolvedValueOnce(new Response('{"done":true}\n'))
    vi.stubGlobal('fetch', fetchMock)

    for await (const chunk of streamChat([], 'system prompt', undefined, controller.signal)) {
      void chunk
    }

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/ollama/api/chat',
      expect.objectContaining({ signal: controller.signal }),
    )
  })

  it('rejects chat errors and missing response bodies', async () => {
    fetchMock.mockResolvedValueOnce(new Response('error', { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)
    const generator = streamChat([], 'system prompt')
    await expect(generator.next()).rejects.toThrow('Ollama error: 500')

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }))
    await expect(streamChat([], 'system prompt').next()).rejects.toThrow('No response body')
  })

  it('reports health when tags are available', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ models: [] })))
    vi.stubGlobal('fetch', fetchMock)

    await expect(checkOllamaHealth()).resolves.toBe(true)
  })
})
