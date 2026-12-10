import { beforeEach, describe, expect, it, vi } from 'vitest'
import { streamChat } from './ollama'
import {
  DEFAULT_SCENARIO_CONFIG,
  createScenarioSession,
  parseScenarioConfig,
  validateScenarioConfig,
  type ScenarioConfig,
} from './scenario'

vi.mock('./ollama', () => ({ streamChat: vi.fn() }))

const keywordConfig: ScenarioConfig & { mode: 'keyword' } = {
  version: 1,
  enabled: true,
  mode: 'keyword',
  templates: [
    { id: 'work', title: '仕事', triggers: ['効率化', 'Voice Chat'], response: '第一の固定文なのだ！', emotion: 'excited' },
    { id: 'meeting', title: '会議', triggers: ['会議'], response: '第二の固定文なのだ！', emotion: 'happy' },
  ],
  fallbackResponse: '聞き返しなのだ！',
  fallbackEmotion: 'normal',
}

async function reply(
  session: ReturnType<typeof createScenarioSession>,
  content: string,
  signal: AbortSignal = new AbortController().signal,
) {
  const result: string[] = []
  const messages = [{ id: 'u', role: 'user' as const, content, timestamp: 1 }]
  for await (const chunk of session.stream(messages, signal)) result.push(chunk)
  return result.join('')
}

beforeEach(() => {
  vi.mocked(streamChat).mockReset()
  vi.mocked(streamChat).mockImplementation(async function* () { yield '{"scenarioId":null}' })
})

describe('keyword scenario mode', () => {
  it('matches later entries first and repeats them without advancing the sequence', async () => {
    const progress = vi.fn()
    const session = createScenarioSession(keywordConfig, 'test-model', progress)
    expect(await reply(session, '会議を減らしたい')).toBe('[emotion:happy]第二の固定文なのだ！')
    expect(await reply(session, 'もう一度会議について')).toBe('[emotion:happy]第二の固定文なのだ！')
    expect(await reply(session, '効率化したい')).toBe('[emotion:excited]第一の固定文なのだ！')
    expect(streamChat).not.toHaveBeenCalled()
    expect(progress).not.toHaveBeenCalled()
  })

  it('uses list priority rather than keyword position in the utterance', async () => {
    const session = createScenarioSession(keywordConfig, 'test-model', vi.fn())
    expect(await reply(session, '会議の効率化について')).toBe('[emotion:excited]第一の固定文なのだ！')
    expect(streamChat).not.toHaveBeenCalled()
  })

  it('normalizes width and case before literal substring matching', async () => {
    const session = createScenarioSession(keywordConfig, 'test-model', vi.fn())
    expect(await reply(session, 'ＶＯＩＣＥ ＣＨＡＴの話をして')).toBe('[emotion:excited]第一の固定文なのだ！')
    expect(streamChat).not.toHaveBeenCalled()
  })

  it('uses the configured fallback without asking the model', async () => {
    const session = createScenarioSession(keywordConfig, 'test-model', vi.fn())
    expect(await reply(session, 'こんにちは')).toBe('[emotion:normal]聞き返しなのだ！')
    expect(streamChat).not.toHaveBeenCalled()
  })

  it('preserves keyword mode when settings are loaded again', () => {
    expect(parseScenarioConfig(JSON.stringify(keywordConfig))).toHaveProperty('mode', 'keyword')
  })

  it('rejects unsupported scenario modes and falls back on invalid stored data', () => {
    const invalid = { ...keywordConfig, mode: 'random' }

    expect(validateScenarioConfig(invalid)).toBe(false)
    expect(parseScenarioConfig(JSON.stringify(invalid))).toEqual(DEFAULT_SCENARIO_CONFIG)
  })

  it('keeps legacy configs without mode in sequential mode', async () => {
    const legacy = {
      version: keywordConfig.version,
      enabled: keywordConfig.enabled,
      templates: keywordConfig.templates,
      fallbackResponse: keywordConfig.fallbackResponse,
      fallbackEmotion: keywordConfig.fallbackEmotion,
    }
    const parsed = parseScenarioConfig(JSON.stringify(legacy))
    const progress = vi.fn()
    const session = createScenarioSession(parsed, 'test-model', progress)

    expect(parsed).not.toHaveProperty('mode')
    expect(await reply(session, '効率化')) .toBe('[emotion:excited]第一の固定文なのだ！')
    expect(await reply(session, '会議')) .toBe('[emotion:happy]第二の固定文なのだ！')
    expect(progress.mock.calls.map(([cursor]) => cursor)).toEqual([1, 2])
  })

  it('does not produce output when keyword mode is disabled', async () => {
    const progress = vi.fn()
    const session = createScenarioSession({ ...keywordConfig, enabled: false }, 'test-model', progress)

    expect(await reply(session, '効率化')).toBe('')
    expect(progress).not.toHaveBeenCalled()
    expect(streamChat).not.toHaveBeenCalled()
  })

  it('does not produce output when the caller has already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const progress = vi.fn()
    const session = createScenarioSession(keywordConfig, 'test-model', progress)

    expect(await reply(session, '効率化', controller.signal)).toBe('')
    expect(progress).not.toHaveBeenCalled()
    expect(streamChat).not.toHaveBeenCalled()
  })

  it('uses the configured fallback for blank and overlong keyword input', async () => {
    const progress = vi.fn()
    const session = createScenarioSession(keywordConfig, 'test-model', progress)

    expect(await reply(session, '   ')).toBe('[emotion:normal]聞き返しなのだ！')
    expect(await reply(session, 'x'.repeat(4001))).toBe('[emotion:normal]聞き返しなのだ！')
    expect(progress).not.toHaveBeenCalled()
    expect(streamChat).not.toHaveBeenCalled()
  })

  it('matches trigger text literally, including regular-expression metacharacters', async () => {
    const session = createScenarioSession({
      ...keywordConfig,
      templates: [
        {
          id: 'literal',
          title: 'リテラル',
          triggers: ['a+b'],
          response: '記号もそのまま一致なのだ！',
          emotion: 'happy',
        },
      ],
    }, 'test-model', vi.fn())

    expect(await reply(session, '記号 a+b を含む発言')).toBe('[emotion:happy]記号もそのまま一致なのだ！')
    expect(streamChat).not.toHaveBeenCalled()
  })
})
