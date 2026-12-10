import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage, Emotion } from '../types'
import { streamChat } from './ollama'
import {
  DEFAULT_SCENARIO_CONFIG,
  SCENARIO_STORAGE_KEY,
  createScenarioSession,
  parseScenarioConfig,
  validateScenarioConfig,
  type ScenarioConfig,
  type ScenarioTemplate,
} from './scenario'

vi.mock('./ollama', () => ({
  streamChat: vi.fn(),
}))

const mockedStreamChat = vi.mocked(streamChat)

function chunks(...values: string[]): AsyncGenerator<string, void, undefined> {
  return (async function* () {
    for (const value of values) yield value
  })()
}

function userMessage(content: string): ChatMessage {
  return { id: 'user-1', role: 'user', content, timestamp: 1 }
}

function template(overrides: Partial<ScenarioTemplate> = {}): ScenarioTemplate {
  return {
    id: 'shape-up',
    title: 'シェイプアップ大作戦',
    triggers: ['シェイプアップ大作戦'],
    response: '気合いで進めるのだ！',
    emotion: 'excited',
    ...overrides,
  }
}

function config(overrides: Partial<ScenarioConfig> = {}): ScenarioConfig {
  return {
    version: 1,
    enabled: true,
    templates: [template()],
    fallbackResponse: '次の作戦を待つのだ！',
    fallbackEmotion: 'normal',
    ...overrides,
  }
}

async function collect(stream: AsyncGenerator<string, void, undefined>): Promise<string[]> {
  const values: string[] = []
  for await (const value of stream) values.push(value)
  return values
}

describe('scenario config', () => {
  it('exports a disabled default with two shape-up demo steps', () => {
    expect(SCENARIO_STORAGE_KEY).toBe('zundamon-scenario-config')
    expect(DEFAULT_SCENARIO_CONFIG.enabled).toBe(false)
    expect(DEFAULT_SCENARIO_CONFIG.version).toBe(1)
    expect(DEFAULT_SCENARIO_CONFIG.templates).toHaveLength(2)
    expect(DEFAULT_SCENARIO_CONFIG.templates[0]?.title).toContain('シェイプアップ')
    expect(DEFAULT_SCENARIO_CONFIG.templates[1]?.title).toContain('シェイプアップ')
    expect(validateScenarioConfig(DEFAULT_SCENARIO_CONFIG)).toBe(true)
  })

  it('accepts a valid config without changing stored whitespace', () => {
    const value = config({ templates: [template({ response: '  そのまま読むのだ！  ' })] })

    expect(validateScenarioConfig(value)).toBe(true)
    expect(parseScenarioConfig(JSON.stringify(value)).templates[0]?.response).toBe('  そのまま読むのだ！  ')

    const stored = {
      ...value,
      unexpected: 'drop me',
      templates: [{ ...value.templates[0], unexpected: 'drop me too' }],
    }
    const parsed = parseScenarioConfig(JSON.stringify(stored))
    expect(parsed).not.toHaveProperty('unexpected')
    expect(parsed.templates[0]).not.toHaveProperty('unexpected')
  })

  it('accepts a full-sized Japanese config without losing it on reload', () => {
    const templates = Array.from({ length: 20 }, (_, index) => template({
      id: `step-${index}`,
      title: `作戦 ${index}`,
      triggers: Array.from({ length: 8 }, () => 'あ'.repeat(300)),
      response: 'い'.repeat(1000),
    }))
    const value = config({ templates })
    const raw = JSON.stringify(value)

    expect(new TextEncoder().encode(raw).length).toBeGreaterThan(100_000)
    expect(validateScenarioConfig(value)).toBe(true)
    expect(parseScenarioConfig(raw).templates).toHaveLength(20)
  })

  it.each([
    ['wrong version', { version: 2 }],
    ['missing enabled', { enabled: 'true' }],
    ['no templates', { templates: [] }],
    ['too many templates', { templates: Array.from({ length: 21 }, (_, index) => template({ id: `step-${index}` })) }],
    ['too many triggers', { templates: [template({ triggers: Array.from({ length: 9 }, (_, index) => `cue-${index}`) })] }],
    ['empty trigger', { templates: [template({ triggers: ['   '] })] }],
    ['long trigger', { templates: [template({ triggers: ['x'.repeat(301)] })] }],
    ['long title', { templates: [template({ title: 'x'.repeat(81) })] }],
    ['long response', { templates: [template({ response: 'x'.repeat(1001) })] }],
    ['long fallback', { fallbackResponse: 'x'.repeat(1001) }],
    ['invalid emotion', { templates: [template({ emotion: 'sleepy' as Emotion })] }],
    ['duplicate id', { templates: [template(), template({ id: 'shape-up' })] }],
    ['unsafe id', { templates: [template({ id: '../shape-up' })] }],
    ['whitespace only response', { templates: [template({ response: '   ' })] }],
  ] as const)('rejects %s', (_label, patch) => {
    expect(validateScenarioConfig({ ...config(), ...patch })).toBe(false)
  })

  it('rejects malformed, oversized, and structurally invalid stored JSON', () => {
    expect(parseScenarioConfig('{not-json')).toEqual(DEFAULT_SCENARIO_CONFIG)
    expect(parseScenarioConfig(null)).toEqual(DEFAULT_SCENARIO_CONFIG)
    expect(parseScenarioConfig(JSON.stringify({ ...config(), fallbackResponse: 4 }))).toEqual(DEFAULT_SCENARIO_CONFIG)
    expect(parseScenarioConfig('x'.repeat(1_048_577))).toEqual(DEFAULT_SCENARIO_CONFIG)
  })
})

describe('scenario session', () => {
  beforeEach(() => {
    mockedStreamChat.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does nothing when scenario mode is disabled', async () => {
    const progress = vi.fn()
    const session = createScenarioSession(config({ enabled: false }), 'test-model', progress)

    await expect(collect(session.stream([userMessage('シェイプアップ大作戦')], new AbortController().signal))).resolves.toEqual([])
    expect(progress).not.toHaveBeenCalled()
    expect(mockedStreamChat).not.toHaveBeenCalled()
  })

  it('selects the current step by an exact normalized trigger and preserves the response exactly', async () => {
    const progress = vi.fn()
    const session = createScenarioSession(config({ templates: [template({ response: '  固定セリフ  ' })] }), 'test-model', progress)

    await expect(collect(session.stream([userMessage('  シェイプアップ大作戦  ')], new AbortController().signal))).resolves.toEqual([
      '[emotion:excited]  固定セリフ  ',
    ])
    expect(progress).toHaveBeenCalledWith(1)
    expect(mockedStreamChat).not.toHaveBeenCalled()
  })

  it('falls back without classifying blank or overlong input', async () => {
    const session = createScenarioSession(config(), 'test-model', vi.fn())
    const signal = new AbortController().signal

    await expect(collect(session.stream([userMessage('   ')], signal))).resolves.toEqual([
      '[emotion:normal]次の作戦を待つのだ！',
    ])
    await expect(collect(session.stream([userMessage('x'.repeat(4001))], signal))).resolves.toEqual([
      '[emotion:normal]次の作戦を待つのだ！',
    ])
    expect(mockedStreamChat).not.toHaveBeenCalled()
  })

  it('does not use a substring as an exact trigger', async () => {
    mockedStreamChat.mockReturnValue(chunks('{"scenarioId":null}'))
    const session = createScenarioSession(config(), 'test-model', vi.fn())

    await expect(collect(session.stream([userMessage('シェイプアップ大作戦で')], new AbortController().signal))).resolves.toEqual([
      '[emotion:normal]次の作戦を待つのだ！',
    ])
    expect(mockedStreamChat).toHaveBeenCalledTimes(1)
  })

  it('classifies only against the current step and never includes response bodies', async () => {
    mockedStreamChat.mockReturnValue(chunks('{"scenarioId":"shape-up"}'))
    const candidate = template({ response: 'SECRET_RESPONSE_MUST_NOT_BE_SENT' })
    const progress = vi.fn()
    const session = createScenarioSession(config({ templates: [candidate] }), 'test-model', progress)
    const controller = new AbortController()

    await expect(collect(session.stream([userMessage('業務を変える相談なのだ')], controller.signal))).resolves.toEqual([
      '[emotion:excited]SECRET_RESPONSE_MUST_NOT_BE_SENT',
    ])
    const [, prompt, model, signal, think] = mockedStreamChat.mock.calls[0] ?? []
    expect(model).toBe('test-model')
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(think).toBe(false)
    expect(prompt).toContain('shape-up')
    expect(prompt).toContain('シェイプアップ大作戦')
    expect(prompt).toContain('シェイプアップ大作戦')
    expect(prompt).toContain('業務を変える相談なのだ')
    expect(prompt).toContain('データ')
    expect(prompt).not.toContain('SECRET_RESPONSE_MUST_NOT_BE_SENT')
    expect(signal?.aborted).toBe(true)
    expect(progress).toHaveBeenCalledWith(1)
  })

  it.each([
    ['null classification', '{"scenarioId":null}'],
    ['wrong id', '{"scenarioId":"other"}'],
    ['future id', '{"scenarioId":"future"}'],
    ['extra prose', '{"scenarioId":"shape-up"} 余計な文'],
    ['malformed json', 'not-json'],
    ['oversized classifier output', `{"scenarioId":"shape-up","padding":"${'x'.repeat(290)}"}`],
  ])('uses fallback for %s', async (_label, classifierOutput) => {
    mockedStreamChat.mockReturnValue(chunks(classifierOutput))
    const progress = vi.fn()
    const session = createScenarioSession(config(), 'test-model', progress)

    await expect(collect(session.stream([userMessage('別の相談')], new AbortController().signal))).resolves.toEqual([
      '[emotion:normal]次の作戦を待つのだ！',
    ])
    expect(progress).not.toHaveBeenCalled()
  })

  it('uses fallback when the classifier fails without speaking classifier text', async () => {
    mockedStreamChat.mockImplementation(() => {
      throw new Error('network down')
    })
    const session = createScenarioSession(config(), 'test-model', vi.fn())

    await expect(collect(session.stream([userMessage('別の相談')], new AbortController().signal))).resolves.toEqual([
      '[emotion:normal]次の作戦を待つのだ！',
    ])
  })

  it('shares the cursor across calls and only permits the next step after a selected reply', async () => {
    mockedStreamChat.mockReturnValue(chunks('{"scenarioId":"step-two"}'))
    const progress = vi.fn()
    const session = createScenarioSession(config({
      templates: [
        template({ id: 'step-one', title: '一', triggers: ['開始'], response: '一つ目' }),
        template({ id: 'step-two', title: '二', triggers: ['続き'], response: '二つ目' }),
      ],
    }), 'test-model', progress)
    const signal = new AbortController().signal

    await expect(collect(session.stream([userMessage('開始')], signal))).resolves.toEqual(['[emotion:excited]一つ目'])
    await expect(collect(session.stream([userMessage('続き')], signal))).resolves.toEqual(['[emotion:excited]二つ目'])
    expect(progress.mock.calls.map(([cursor]) => cursor)).toEqual([1, 2])
  })

  it('reports cursor zero when a progressed session is reset', async () => {
    const progress = vi.fn()
    const session = createScenarioSession(config(), 'test-model', progress)

    await collect(session.stream([userMessage('シェイプアップ大作戦')], new AbortController().signal))
    session.reset()

    expect(progress.mock.calls.map(([cursor]) => cursor)).toEqual([1, 0])
  })

  it('does not advance on no-match and returns fallback after completion', async () => {
    mockedStreamChat.mockReturnValue(chunks('{"scenarioId":null}'))
    const progress = vi.fn()
    const session = createScenarioSession(config({
      templates: [template({ id: 'only', triggers: ['開始'], response: '完了' })],
    }), 'test-model', progress)
    const signal = new AbortController().signal

    await collect(session.stream([userMessage('違う')], signal))
    await expect(collect(session.stream([userMessage('開始')], signal))).resolves.toEqual(['[emotion:excited]完了'])
    await expect(collect(session.stream([userMessage('開始')], signal))).resolves.toEqual(['[emotion:normal]次の作戦を待つのだ！'])
    expect(progress.mock.calls.map(([cursor]) => cursor)).toEqual([1])
  })

  it('resets the cursor and invalidates pending turns', async () => {
    let release: (() => void) | undefined
    mockedStreamChat.mockReturnValue((async function* () {
      await new Promise<void>((resolve) => { release = resolve })
      yield '{"scenarioId":"shape-up"}'
    })())
    const progress = vi.fn()
    const session = createScenarioSession(config(), 'test-model', progress)
    const controller = new AbortController()
    const pending = collect(session.stream([userMessage('分類待ち')], controller.signal))

    await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    session.reset()
    release?.()
    await expect(pending).resolves.toEqual([])
    expect(progress).toHaveBeenCalledWith(0)
    await expect(collect(session.stream([userMessage('シェイプアップ大作戦')], new AbortController().signal))).resolves.toEqual([
      '[emotion:excited]気合いで進めるのだ！',
    ])
  })

  it('does not yield or advance when the caller aborts', async () => {
    mockedStreamChat.mockReturnValue((async function* () {
      await new Promise<void>((resolve) => setTimeout(resolve, 50))
      yield '{"scenarioId":"shape-up"}'
    })())
    const progress = vi.fn()
    const session = createScenarioSession(config(), 'test-model', progress)
    const controller = new AbortController()
    const pending = collect(session.stream([userMessage('分類待ち')], controller.signal))

    controller.abort()
    await expect(pending).resolves.toEqual([])
    expect(progress).not.toHaveBeenCalled()
  })

  it('aborts a slow classifier within the ten second limit', async () => {
    vi.useFakeTimers()
    let observedSignal: AbortSignal | undefined
    mockedStreamChat.mockImplementation((_messages, _prompt, _model, signal) => {
      observedSignal = signal
      return (async function* () {
        await new Promise<void>(() => undefined)
        yield* []
      })()
    })
    const session = createScenarioSession(config(), 'test-model', vi.fn())
    const pending = collect(session.stream([userMessage('分類待ち')], new AbortController().signal))

    await vi.advanceTimersByTimeAsync(10_001)
    expect(observedSignal?.aborted).toBe(true)
    await expect(pending).resolves.toEqual(['[emotion:normal]次の作戦を待つのだ！'])
  })

  it('does not classify when the external signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const session = createScenarioSession(config(), 'test-model', vi.fn())

    await expect(collect(session.stream([userMessage('シェイプアップ大作戦')], controller.signal))).resolves.toEqual([])
    expect(mockedStreamChat).not.toHaveBeenCalled()
  })
})
