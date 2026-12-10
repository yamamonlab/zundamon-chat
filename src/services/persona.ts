import { ZUNDAMON_SYSTEM_PROMPT } from '../types'
import { streamChat } from './ollama'
import type { ChatMessage } from '../types'

export type PersonaVariant = 'normal'

export const PERSONA_VARIANTS: readonly PersonaVariant[] = ['normal']
export const DEFAULT_PERSONA_VARIANT: PersonaVariant = 'normal'
export const PERSONA_STORAGE_KEY = 'zundamon-persona-variant'

export function isPersonaVariant(value: string | null | undefined): value is PersonaVariant {
  return value === 'normal'
}

export function resolvePersonaVariant(search: string, stored: string | null): PersonaVariant {
  const params = new URLSearchParams(search)
  const queryValue = params.get('persona') ?? params.get('variant')
  if (isPersonaVariant(queryValue)) return queryValue
  if (isPersonaVariant(stored)) return stored
  return DEFAULT_PERSONA_VARIANT
}

export function getChatStorageKey(persona: PersonaVariant = DEFAULT_PERSONA_VARIANT): string {
  void persona
  return 'zundamon-chat-messages'
}

export function getPersonaSystemPrompt(persona: PersonaVariant = DEFAULT_PERSONA_VARIANT): string {
  void persona
  return ZUNDAMON_SYSTEM_PROMPT
}

export function streamPersonaChat(
  messages: ChatMessage[],
  persona: PersonaVariant,
  model?: string,
  signal?: AbortSignal,
  think = false,
) {
  return streamChat(messages, getPersonaSystemPrompt(persona), model, signal, think)
}
