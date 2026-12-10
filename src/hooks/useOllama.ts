import { useState, useCallback, useRef, useEffect } from 'react'
import { checkOllamaHealth } from '../services/ollama'
import { OLLAMA_CONFIG } from '../types'
import { getChatStorageKey, streamPersonaChat, type PersonaVariant } from '../services/persona'
import type { ChatMessage, Emotion } from '../types'
import type { ScenarioResponseStream } from '../services/scenario'

const MAX_MESSAGES = 100

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const msg = value as Record<string, unknown>
  const validEmotions: readonly Emotion[] = ['normal', 'happy', 'excited', 'angry', 'surprised', 'thinking', 'sad', 'smug'] as const
  return (
    typeof msg.id === 'string' &&
    (msg.role === 'user' || msg.role === 'assistant') &&
    typeof msg.content === 'string' &&
    typeof msg.timestamp === 'number' &&
    (msg.emotion === undefined || validEmotions.includes(msg.emotion as Emotion))
  )
}

// LLM出力から感情タグを抽出
function parseEmotionTag(text: string): Emotion {
  const tagMatch = text.match(/^\[emotion:([a-z]+)\]/)
  if (!tagMatch) return 'normal'

  const emotion = tagMatch[1] as Emotion
  const validEmotions: readonly Emotion[] = ['normal', 'happy', 'excited', 'angry', 'surprised', 'thinking', 'sad', 'smug'] as const

  return validEmotions.includes(emotion) ? emotion : 'normal'
}

// LLM出力から感情タグを除去して本文のみを取得
function stripEmotionTag(text: string): string {
  return text.replace(/^\[emotion:[a-z]+\]\s*/, '')
}

function saveMessages(messages: ChatMessage[], storageKey: string): void {
  try {
    const trimmed = messages.slice(-MAX_MESSAGES)
    localStorage.setItem(storageKey, JSON.stringify(trimmed))
  } catch {
    // localStorageが利用できない場合は静かに失敗
  }
}

function loadMessages(storageKey: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw === null) {
      return []
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed.filter(isChatMessage)
  } catch {
    return []
  }
}

export function useOllama(
  model: string = OLLAMA_CONFIG.model,
  think = false,
  persona: PersonaVariant = 'normal',
  responseStream?: ScenarioResponseStream,
) {
  const storageKey = getChatStorageKey(persona)
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadMessages(storageKey))
  const [isGenerating, setIsGenerating] = useState(false)
  const messagesRef = useRef<ChatMessage[]>(messages)
  const modelRef = useRef(model)
  const thinkRef = useRef(think)
  const personaRef = useRef(persona)
  const responseStreamRef = useRef(responseStream)
  useEffect(() => { responseStreamRef.current = responseStream }, [responseStream])
  // eslint-disable-next-line react-hooks/refs -- streaming callbacks must observe the selected model.
  modelRef.current = model
  // eslint-disable-next-line react-hooks/refs -- streaming callbacks must observe the selected mode.
  thinkRef.current = think
  // eslint-disable-next-line react-hooks/refs -- streaming callbacks must observe the selected persona.
  personaRef.current = persona

  const isGeneratingRef = useRef(false)
  const generationRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)

  const sendMessage = useCallback(async (text: string): Promise<void> => {
    // 二重送信防止ロック
    if (isGeneratingRef.current) return
    isGeneratingRef.current = true

    const generation = generationRef.current + 1
    generationRef.current = generation
    abortControllerRef.current?.abort()
    const abortController = new AbortController()
    abortControllerRef.current = abortController
    const thinkForTurn = thinkRef.current

    const userMessage: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
    }

    const assistantMessage: ChatMessage = {
      id: generateId(),
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    }

    // 会話履歴をローカルで確定してから state を更新
    // setMessages 内の ref 更新は即時反映を保証しないため、
    // chatHistory をローカル変数から直接組み立てる
    const nextMessages = [...messagesRef.current, userMessage, assistantMessage]
    const chatHistory = nextMessages.slice(0, -1)

    setMessages(nextMessages)
    messagesRef.current = nextMessages
    setIsGenerating(true)

    try {
      let fullContent = ''

      const stream = responseStreamRef.current?.(chatHistory, abortController.signal) ?? streamPersonaChat(
        chatHistory,
        personaRef.current,
        modelRef.current,
        abortController.signal,
        thinkForTurn,
      )
      for await (const chunk of stream) {
        if (generationRef.current !== generation) return
        fullContent += chunk
        // 感情を抽出
        const emotion = parseEmotionTag(fullContent)
        // 感情タグを除去してユーザーに見せる内容を作成
        const displayContent = stripEmotionTag(fullContent)
        const updatedMessages = messagesRef.current.map((m) =>
          m.id === assistantMessage.id ? { ...m, content: displayContent, emotion } : m,
        )
        messagesRef.current = updatedMessages
        setMessages(updatedMessages)
      }
    } catch (error: unknown) {
      if (generationRef.current !== generation || abortController.signal.aborted) return
      const errorMessage = error instanceof Error ? error.message : '不明なエラー'
      const updatedMessages = messagesRef.current.map((m) =>
        m.id === assistantMessage.id
          ? { ...m, content: `エラーなのだ...: ${errorMessage}` }
          : m,
      )
      messagesRef.current = updatedMessages
      setMessages(updatedMessages)
    } finally {
      if (generationRef.current === generation) {
        abortControllerRef.current = null
        setIsGenerating(false)
        isGeneratingRef.current = false
      }
    }
  }, [])

  const stop = useCallback((): void => {
    generationRef.current += 1
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    isGeneratingRef.current = false
    setIsGenerating(false)
  }, [])

  const checkHealth = useCallback(async (): Promise<boolean> => {
    return checkOllamaHealth()
  }, [])

  const clearMessages = useCallback(() => {
    stop()
    messagesRef.current = []
    setMessages([])
  }, [stop])

  useEffect(() => {
    saveMessages(messages, storageKey)
  }, [messages, storageKey])

  useEffect(() => {
    return (): void => {
      generationRef.current += 1
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      isGeneratingRef.current = false
    }
  }, [])

  return { messages, isGenerating, sendMessage, stop, checkHealth, clearMessages } as const
}
