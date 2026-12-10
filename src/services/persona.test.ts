import { describe, expect, it, vi } from 'vitest'
import { ZUNDAMON_SYSTEM_PROMPT } from '../types'
import { streamChat } from './ollama'
import {
  DEFAULT_PERSONA_VARIANT,
  getChatStorageKey,
  getPersonaSystemPrompt,
  resolvePersonaVariant,
  streamPersonaChat,
} from './persona'

vi.mock('./ollama', () => ({
  streamChat: vi.fn(() => (async function* () {
    yield 'mock response'
  })()),
}))

describe('web persona variants', () => {
  it('defaults the web surface to the normal Zundamon persona', () => {
    expect(resolvePersonaVariant('', null)).toBe('normal')
    expect(DEFAULT_PERSONA_VARIANT).toBe('normal')
  })

  it('resolves explicit normal query and falls back to default for unknown values', () => {
    expect(resolvePersonaVariant('?persona=normal', null)).toBe('normal')
    expect(resolvePersonaVariant('?persona=unknown', 'normal')).toBe('normal')
    expect(resolvePersonaVariant('', 'unknown')).toBe(DEFAULT_PERSONA_VARIANT)
  })

  it('returns the canonical chat storage key', () => {
    expect(getChatStorageKey('normal')).toBe('zundamon-chat-messages')
  })

  it('uses the Zundamon system prompt with emotion tags', () => {
    const prompt = getPersonaSystemPrompt('normal')
    expect(prompt).toBe(ZUNDAMON_SYSTEM_PROMPT)
    expect(prompt).toContain('[emotion:xxx]')
  })

  it('forwards the persona prompt to the shared streaming caller', async () => {
    const signal = new AbortController().signal
    const stream = streamPersonaChat([], 'normal', 'test-model', signal, true)
    const chunks: string[] = []
    for await (const chunk of stream) chunks.push(chunk)

    expect(chunks).toEqual(['mock response'])
    expect(vi.mocked(streamChat)).toHaveBeenCalledWith(
      [], ZUNDAMON_SYSTEM_PROMPT, 'test-model', signal, true,
    )
  })
})
