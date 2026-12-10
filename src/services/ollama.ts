import { OLLAMA_CONFIG, OLLAMA_MODELS } from '../types'
import type { ChatMessage } from '../types'
import { resolveServiceBase } from './serviceEndpoints'

interface OllamaMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface OllamaModelAvailability {
  requiredModels: string[]
  installedModels: string[]
  missingModels: string[]
  selectedModelInstalled: boolean
}

function getTagName(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null
  const tag = value as Record<string, unknown>
  const name = typeof tag.name === 'string' ? tag.name : tag.model
  return typeof name === 'string' && name.trim().length > 0 ? name : null
}

export function parseOllamaModelTags(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return []
  const models = (data as { models?: unknown }).models
  if (!Array.isArray(models)) return []

  return [...new Set(models.map(getTagName).filter((name): name is string => name !== null))]
}

export function deriveOllamaModelAvailability(
  installedModels: string[],
  selectedModel: string,
): OllamaModelAvailability {
  const requiredModels = Object.values(OLLAMA_MODELS).map(({ model }) => model)
  const installed = new Set(installedModels)

  return {
    requiredModels,
    installedModels,
    missingModels: requiredModels.filter((model) => !installed.has(model)),
    selectedModelInstalled: installed.has(selectedModel),
  }
}

export async function getOllamaModelTags(): Promise<string[]> {
  const res = await fetch(`${resolveServiceBase('ollama')}/api/tags`, { signal: AbortSignal.timeout(3000) })
  if (!res.ok) throw new Error(`Ollama tags error: ${res.status}`)
  return parseOllamaModelTags(await res.json())
}

export async function* streamChat(
  messages: ChatMessage[],
  systemPrompt: string,
  model?: string,
  signal?: AbortSignal,
  think = false,
): AsyncGenerator<string, void, undefined> {
  const ollamaMessages: OllamaMessage[] = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ]

  const response = await fetch(`${resolveServiceBase('ollama')}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model ?? OLLAMA_CONFIG.model,
      messages: ollamaMessages,
      stream: true,
      think,
    }),
    signal,
  })

  if (!response.ok) {
    throw new Error(`Ollama error: ${response.status}`)
  }

  const reader = response.body?.getReader()
  if (!reader) throw new Error('No response body')

  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      if (!line.trim()) continue
      try {
        const json = JSON.parse(line) as { message?: { content: string }; done?: boolean }
        if (json.message?.content) {
          yield json.message.content
        }
        if (json.done) return
      } catch {
        // 不完全なJSONは無視
      }
    }
  }
}

export async function checkOllamaHealth(): Promise<boolean> {
  try {
    await getOllamaModelTags()
    return true
  } catch {
    return false
  }
}
