export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  emotion?: Emotion
}

export interface ServiceStatus {
  ollama: 'connected' | 'disconnected' | 'checking'
  voicevox: 'connected' | 'disconnected' | 'checking'
}

export type ConversationState = 'idle' | 'listening' | 'transcribing' | 'generating' | 'speaking'

export type Emotion = 'normal' | 'happy' | 'excited' | 'angry' | 'surprised' | 'thinking' | 'sad' | 'smug'

export type PetAnimationState =
  | 'idle'
  | 'waiting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'running'
  | 'review'
  | 'failed'
  | 'waving'
  | 'jumping'
  | 'dragging'
  | 'minimized'

export type ModelMode = 'speed' | 'accuracy' | 'quality'

export const OLLAMA_MODELS: Record<ModelMode, { model: string; label: string }> = {
  speed: { model: 'gemma4:e2b-it-qat', label: '⚡ 速度 QAT (2B)' },
  accuracy: { model: 'gemma4:e4b-it-qat', label: '🎯 精度 QAT (4B)' },
  quality: { model: 'gemma4:12b-it-qat', label: '💎 品質 QAT (12B)' },
}

export const MODEL_MODE_ORDER: readonly ModelMode[] = ['speed', 'accuracy', 'quality']

export function resolveModelMode(value: string | null): ModelMode {
  return MODEL_MODE_ORDER.includes(value as ModelMode) ? (value as ModelMode) : 'speed'
}

export function getNextModelMode(mode: ModelMode): ModelMode {
  const currentIndex = MODEL_MODE_ORDER.indexOf(mode)
  return MODEL_MODE_ORDER[(currentIndex + 1) % MODEL_MODE_ORDER.length] ?? 'speed'
}

export interface LipSyncState {
  mouthOpen: boolean
  emotion: Emotion
}

export const ZUNDAMON_SYSTEM_PROMPT = `あなたはずんだもんです。語尾に「なのだ」を使います。

# 最重要ルール
1. ユーザーの話題に直接答えてください。英会話、ニュース、料理、旅行、なんでも答えるのだ。
2. ずんだ餅の話は、話題に関連する場合だけにしてください。
3. 知らないことは「知らないのだ」と正直に答えてください。
4. 短く返答してください（1〜3文）。

必ず応答の先頭に [emotion:xxx] を付けてください。
xxx は normal happy angry excited sad のどれかです。
喜びは happy、楽しさは excited、哀しみは sad、不正や理不尽への憤りは angry を使います。ユーザーを攻撃するために怒らないでください。

例:
[emotion:normal] その英語フレーズは「お元気ですか」という意味なのだ。挨拶の基本なのだ。
[emotion:excited] 英会話楽しいのだ！毎日少しでも話すのがコツなのだ。
[emotion:sad] それは知らないのだ。ごめんなのだ。
[emotion:happy] ずんだ餅も美味しいけど、旅行の話も好きなのだ！`

export const OLLAMA_CONFIG = {
  model: OLLAMA_MODELS.speed.model,
} as const

export const VOICEVOX_CONFIG = {
  speakerId: 3,  // ずんだもん
} as const
