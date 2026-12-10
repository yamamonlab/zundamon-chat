import { useState, useRef, useCallback, useEffect } from 'react'
import { VoiceActivityDetector } from '../services/vad'
import { createSentenceChunker } from '../services/sentenceChunker'
import { AudioPlaybackQueue } from '../services/audioQueue'
import { transcribeWithWhisper } from '../services/speechRecognition'
import { synthesizeVoice } from '../services/voicevox'
import {
  createConversationLatency,
  getSpokenResponseText,
} from '../services/conversationLatency'
import { streamPersonaChat, type PersonaVariant } from '../services/persona'
import type { ScenarioResponseStream } from '../services/scenario'
import type {
  ConversationLatencyTracker,
  LatencyMetric,
  LatencySnapshot,
} from '../services/conversationLatency'
import { OLLAMA_CONFIG, VOICEVOX_CONFIG } from '../types'
import type { ChatMessage, ConversationState, Emotion } from '../types'

// 有効な感情値のリスト
const VALID_EMOTIONS: readonly Emotion[] = [
  'normal', 'happy', 'excited', 'angry', 'surprised', 'thinking', 'sad', 'smug',
] as const

// 文字起こし結果の最小文字数（これ未満は無視してリスニングに戻る）
const MIN_TRANSCRIPTION_LENGTH = 2

// 最大録音時間（これを超えると強制的にspeechEndとして処理）
const MAX_RECORDING_MS = 30000

// ストリーム完了後、キューが空になるのを待つ猶予時間 (ms)
const POST_SPEAK_GRACE_MS = 200

// 感情タグの正規表現
const EMOTION_TAG_REGEX = /^\[emotion:([a-z]+)\]\s*/

/** 一意なIDを生成する */
function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

/** LLM出力から感情を抽出する */
function parseEmotion(text: string): Emotion {
  const match = text.match(EMOTION_TAG_REGEX)
  if (!match) return 'normal'

  const candidate = match[1] as Emotion
  return VALID_EMOTIONS.includes(candidate) ? candidate : 'normal'
}

/** LLM出力から感情タグを除去する */
function stripEmotionTag(text: string): string {
  return text.replace(EMOTION_TAG_REGEX, '')
}

/** MediaRecorder対応フォーマットを検出する */
function findSupportedMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ]
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime
  }
  return ''
}

export interface UseRealtimeConversationReturn {
  /** 現在の会話状態 */
  state: ConversationState
  /** 会話ループが稼働中かどうか */
  isActive: boolean
  /** ずんだもんの現在の感情 */
  emotion: Emotion
  /** 再生中の音声振幅（0〜1） */
  amplitude: number
  /** VADの現在のエネルギーレベル */
  vadEnergy: number
  /** チャットメッセージの履歴 */
  messages: ChatMessage[]
  /** 直近の音声ターンで観測した区間別レイテンシ */
  latency: LatencySnapshot | null
  /** マイクを取得して会話ループを開始する */
  start: () => Promise<boolean>
  /** 会話ループを終了し、アイドルに戻す */
  stop: () => void
}

export function useRealtimeConversation(
  model: string = OLLAMA_CONFIG.model,
  think = false,
  persona: PersonaVariant = 'normal',
  responseStream?: ScenarioResponseStream,
): UseRealtimeConversationReturn {
  // --- State ---
  const [state, setState] = useState<ConversationState>('idle')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [emotion, setEmotion] = useState<Emotion>('normal')
  const [amplitude, setAmplitude] = useState<number>(0)
  const [vadEnergy, setVadEnergy] = useState<number>(0)
  const [latency, setLatency] = useState<LatencySnapshot | null>(null)

  // --- Refs（リスナーやループ内で最新値を参照するため） ---
  const messagesRef = useRef<ChatMessage[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const vadRef = useRef<VoiceActivityDetector | null>(null)
  const audioQueueRef = useRef<AudioPlaybackQueue | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const stoppedRef = useRef<boolean>(false)
  const modelRef = useRef(model)
  const thinkRef = useRef(think)
  const personaRef = useRef(persona)
  const responseStreamRef = useRef(responseStream)
  useEffect(() => { responseStreamRef.current = responseStream }, [responseStream])
  // eslint-disable-next-line react-hooks/refs -- long-running audio callbacks must observe the selected model.
  modelRef.current = model
  // eslint-disable-next-line react-hooks/refs -- long-running audio callbacks must observe the selected mode.
  thinkRef.current = think
  // eslint-disable-next-line react-hooks/refs -- long-running audio callbacks must observe the selected persona.
  personaRef.current = persona
  const isTransitioningRef = useRef<boolean>(false)
  const stateRef = useRef<ConversationState>('idle')
  const maxRecordingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const visibilityHandlerRef = useRef<(() => void) | null>(null)
  const generationRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)
  const latencyTrackerRef = useRef<ConversationLatencyTracker | null>(null)

  // messagesRef を常に最新の state と同期させる
  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  // stateRef も同期
  useEffect(() => {
    stateRef.current = state
  }, [state])

  // ========== 状態遷移 ==========
  const transitionTo = useCallback((nextState: ConversationState): void => {
    stateRef.current = nextState
    setState(nextState)
  }, [])

  const isGenerationCurrent = useCallback((generation: number, signal: AbortSignal): boolean => {
    return generationRef.current === generation && !stoppedRef.current && !signal.aborted
  }, [])

  // ========== 録音ヘルパー ==========
  /** 現在の MediaStream で新しい MediaRecorder を開始する */
  const startRecording = useCallback((): void => {
    const stream = streamRef.current
    if (!stream) return

    // 既に録音中ならスキップ（重複録音防止）
    if (mediaRecorderRef.current?.state === 'recording') return

    // Pre-rollは後続の改善課題とし、無音を録り続けないため発話検出後だけ録音する。
    const mimeType = findSupportedMimeType()
    const recorder = new MediaRecorder(stream, {
      mimeType,
      audioBitsPerSecond: 64000,
    })

    chunksRef.current = []

    recorder.ondataavailable = (e: BlobEvent): void => {
      if (e.data.size > 0) {
        chunksRef.current.push(e.data)
      }
    }

    mediaRecorderRef.current = recorder
    recorder.start(1000) // 1秒ごとにデータ収集
  }, [])

  /** 現在録音中の MediaRecorder を停止し、Blob を返す */
  const stopRecording = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current
      if (!recorder || recorder.state !== 'recording') {
        mediaRecorderRef.current = null
        resolve(null)
        return
      }

      recorder.onstop = (): void => {
        const chunks = chunksRef.current
        const mimeType = chunks[0]?.type || 'audio/webm'
        const blob = new Blob(chunks, { type: mimeType })
        chunksRef.current = []
        mediaRecorderRef.current = null
        resolve(blob)
      }

      recorder.stop()
    })
  }, [])

  // ========== speechEnd 処理（中核フロー） ==========
  const handleSpeechEnd = useCallback(async (): Promise<void> => {
    const generation = generationRef.current
    const abortController = abortControllerRef.current
    if (!abortController || !isGenerationCurrent(generation, abortController.signal)) return
    // 二重発火防止
    if (isTransitioningRef.current) return
    isTransitioningRef.current = true
    const latencyTracker = createConversationLatency()
    latencyTrackerRef.current = latencyTracker
    const thinkForTurn = thinkRef.current
    const recordLatency = (metric: LatencyMetric): void => {
      if (!isGenerationCurrent(generation, abortController.signal)) return
      if (!latencyTracker.mark(metric)) return
      setLatency(latencyTracker.snapshot())
    }

    setLatency(latencyTracker.snapshot())

    // 最大録音タイムアウトをクリア
    if (maxRecordingTimerRef.current) {
      clearTimeout(maxRecordingTimerRef.current)
      maxRecordingTimerRef.current = null
    }

    try {
      // 1. 録音を停止して音声Blobを取得
      const audioBlob = await stopRecording()
      if (!audioBlob || !isGenerationCurrent(generation, abortController.signal)) {
        if (isGenerationCurrent(generation, abortController.signal)) {
          isTransitioningRef.current = false
        }
        return
      }

      // 2. 文字起こしへ遷移
      transitionTo('transcribing')

      // 3. VADを一時停止（処理中の誤検出防止）
      vadRef.current?.pause()

      let transcribedText: string
      try {
        transcribedText = await transcribeWithWhisper(audioBlob, abortController.signal)
        recordLatency('asrMs')
      } catch (error: unknown) {
        if (!isGenerationCurrent(generation, abortController.signal)) return
        // 文字起こし失敗時はリスニングに戻る
        console.error('文字起こしエラー:', error)
        transitionTo('listening')
        vadRef.current?.resume(500)
        isTransitioningRef.current = false
        return
      }

      // 4. 空文字または短すぎる場合はリスニングに戻る
      if (transcribedText.length < MIN_TRANSCRIPTION_LENGTH) {
        if (!isGenerationCurrent(generation, abortController.signal)) return
        transitionTo('listening')
        vadRef.current?.resume(500)
        isTransitioningRef.current = false
        return
      }

      if (import.meta.env.DEV) console.log('[Realtime] transcribed:', transcribedText)

      if (!isGenerationCurrent(generation, abortController.signal)) {
        return
      }

      // 5. ユーザーメッセージを追加
      const userMessage: ChatMessage = {
        id: generateId(),
        role: 'user',
        content: transcribedText,
        timestamp: Date.now(),
      }

      // アシスタントメッセージ（空の枠）も先に作成
      const assistantMessage: ChatMessage = {
        id: generateId(),
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        emotion: 'normal',
      }

      // 会話履歴をローカルで確定してから state を更新
      // setMessages 内の ref 更新は即時反映を保証しないため、
      // chatHistory をローカル変数から直接組み立てる
      const nextMessages = [...messagesRef.current, userMessage, assistantMessage]
      const chatHistory = nextMessages.slice(0, -1)

      setMessages(nextMessages)
      messagesRef.current = nextMessages

      // 6. 応答生成へ遷移
      transitionTo('generating')

      // 7. チャンク用の準備
      const chunker = createSentenceChunker()
      const queue = new AudioPlaybackQueue()
      audioQueueRef.current = queue
      let synthesisChain: Promise<void> = Promise.resolve()

      let hasTransitionedToSpeaking = false
      let currentEmotion: Emotion = 'normal'
      let fullContent = ''

      // 音声再生キューのイベントハンドラ
      const onAmplitude = (amp: number): void => {
        if (!isGenerationCurrent(generation, abortController.signal)) return
        setAmplitude(amp)
      }

      const enqueueSentence = (sentence: string, errorLabel: string): void => {
        if (getSpokenResponseText(sentence).length === 0) return
        recordLatency('firstSentenceMs')
        const emotionStripped = stripEmotionTag(sentence)
        if (emotionStripped.trim().length === 0) return

        synthesisChain = synthesisChain.then(async () => {
          if (!isGenerationCurrent(generation, abortController.signal)) return
          try {
            const audioData = await synthesizeVoice(
              emotionStripped,
              VOICEVOX_CONFIG.speakerId,
              abortController.signal,
            )
            if (!isGenerationCurrent(generation, abortController.signal)) return
            recordLatency('firstAudioMs')
            queue.enqueue(audioData)
          } catch (error: unknown) {
            if (isGenerationCurrent(generation, abortController.signal)) {
              console.error(`${errorLabel}音声合成エラー:`, error)
            }
          }
        })
      }

      const onPlaybackStart = (): void => {
        if (!isGenerationCurrent(generation, abortController.signal) || hasTransitionedToSpeaking) return
        hasTransitionedToSpeaking = true
        recordLatency('playbackMs')
        transitionTo('speaking')
      }

      queue.on('amplitude', onAmplitude)
      queue.on('playbackStart', onPlaybackStart)

      // 8. ストリーミング生成＋音声合成ループ

      try {
        const stream = responseStreamRef.current?.(chatHistory, abortController.signal) ?? streamPersonaChat(
          chatHistory,
          personaRef.current,
          modelRef.current,
          abortController.signal,
          thinkForTurn,
        )
        for await (const token of stream) {
          if (!isGenerationCurrent(generation, abortController.signal)) break

          fullContent += token

          // 感情を更新
          currentEmotion = parseEmotion(fullContent)
          setEmotion(currentEmotion)

          // 感情タグを除去した本文でメッセージを更新
          if (getSpokenResponseText(fullContent).length > 0) {
            recordLatency('firstContentMs')
          }
          const displayContent = stripEmotionTag(fullContent)
          setMessages((prev) =>
            !isGenerationCurrent(generation, abortController.signal)
              ? prev
              : prev.map((m) =>
                  m.id === assistantMessage.id
                    ? { ...m, content: displayContent, emotion: currentEmotion }
                    : m,
                ),
          )

          // 文チャンカーにトークンを投入
          const sentence = chunker.feed(token)
          if (sentence !== null) {
            // 完成した文を順番に音声合成してキューに追加
            enqueueSentence(sentence, '')
          }
        }
      } catch (error: unknown) {
        if (!isGenerationCurrent(generation, abortController.signal)) return
        console.error('ストリーミングエラー:', error)
        const errorMessage =
          error instanceof Error ? error.message : '不明なエラー'
        setMessages((prev) =>
          !isGenerationCurrent(generation, abortController.signal)
            ? prev
            : prev.map((m) =>
                m.id === assistantMessage.id
                  ? { ...m, content: `エラーなのだ...: ${errorMessage}` }
                  : m,
              ),
        )
      }

      // 9. フラッシュ：バッファに残っているテキストも合成
      if (isGenerationCurrent(generation, abortController.signal)) {
        const remaining = chunker.flush()
        if (remaining !== null) {
          enqueueSentence(remaining, '最終セグメント')
        }
      }

      // 10. すべての音声合成の完了を待機
      await synthesisChain
      if (!isGenerationCurrent(generation, abortController.signal)) return

      // 11. ストリーム完了後の処理を登録

      const finishSpeaking = (): void => {
        if (!isGenerationCurrent(generation, abortController.signal)) return

        // 猶予期間後にリスニングに戻る
        setTimeout(() => {
          if (!isGenerationCurrent(generation, abortController.signal)) return
          queue.off('amplitude', onAmplitude)
          queue.off('playbackStart', onPlaybackStart)
          queue.stop()
          audioQueueRef.current = null
          setAmplitude(0)
          latencyTracker.cancel()
          if (latencyTrackerRef.current === latencyTracker) {
            latencyTrackerRef.current = null
          }

          transitionTo('listening')
          vadRef.current?.resume(200)
          isTransitioningRef.current = false
        }, POST_SPEAK_GRACE_MS)
      }

      // キューが既に空なら即座に完了処理
      if (!queue.hasPending && audioQueueRef.current === queue) {
        // エンキューされた音声がない場合（テキストのみ等）
        finishSpeaking()
      } else {
        // キューが空になるのを待つ
        const onEmpty = (): void => {
          if (!isGenerationCurrent(generation, abortController.signal)) return
          finishSpeaking()
          queue.off('queueEmpty', onEmpty)
        }
        queue.on('queueEmpty', onEmpty)
      }
    } catch (error: unknown) {
      // 予期せぬエラー時もリスニングに復帰させる
      console.error('handleSpeechEnd 予期せぬエラー:', error)
      if (isGenerationCurrent(generation, abortController.signal)) {
        transitionTo('listening')
        vadRef.current?.resume(500)
      }
      if (isGenerationCurrent(generation, abortController.signal)) {
        isTransitioningRef.current = false
      }
    }
  }, [isGenerationCurrent, transitionTo, stopRecording])

  // ========== start ==========
  const start = useCallback(async (): Promise<boolean> => {
    if (stateRef.current !== 'idle') return true

    const generation = generationRef.current + 1
    generationRef.current = generation
    abortControllerRef.current?.abort()
    const abortController = new AbortController()
    abortControllerRef.current = abortController
    stoppedRef.current = false
    isTransitioningRef.current = false

    // 1. マイクを取得
    let micStream: MediaStream
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      })
    } catch (error: unknown) {
      console.error('マイク取得エラー:', error)
      if (generationRef.current === generation) {
        abortControllerRef.current = null
      }
      return false
    }

    if (!isGenerationCurrent(generation, abortController.signal)) {
      // 取得中に stop() が呼ばれた場合
      micStream.getTracks().forEach((t) => t.stop())
      return false
    }

    streamRef.current = micStream

    // 2. VADを作成
    const vad = new VoiceActivityDetector(micStream)
    vadRef.current = vad

    // 3. VADイベントハンドラを設定
    vad.on('speechStart', (): void => {
      if (!isGenerationCurrent(generation, abortController.signal)) return
      if (import.meta.env.DEV) console.log('[VAD] speechStart detected')
      // 発声開始：録音を開始
      startRecording()

      // 最大録音時間のセーフティタイムアウト
      if (maxRecordingTimerRef.current) {
        clearTimeout(maxRecordingTimerRef.current)
      }
      maxRecordingTimerRef.current = setTimeout(() => {
        if (isGenerationCurrent(generation, abortController.signal) && mediaRecorderRef.current?.state === 'recording') {
          if (import.meta.env.DEV) console.log('[Realtime] Max recording timeout — forcing speechEnd')
          void handleSpeechEnd()
        }
      }, MAX_RECORDING_MS)
    })

    vad.on('speechEnd', (): void => {
      if (!isGenerationCurrent(generation, abortController.signal)) return
      if (import.meta.env.DEV) console.log('[VAD] speechEnd detected')
      void handleSpeechEnd()
    })

    // energy更新を100ms間にスロットリング（60fps setState防止）
    let lastEnergyUpdate = 0
    vad.on('energy', (energy: number): void => {
      if (!isGenerationCurrent(generation, abortController.signal)) return
      const now = Date.now()
      if (now - lastEnergyUpdate >= 100) {
        lastEnergyUpdate = now
        setVadEnergy(energy)
      }
    })

    // 4. リスニング状態へ遷移
    transitionTo('listening')

    // 5. PiPモード等でAudioContextがsuspendedの場合はresumeする
    const audioCtx = vad.audioContextRef
    if (audioCtx?.state === 'suspended') {
      await audioCtx.resume()
    }

    if (!isGenerationCurrent(generation, abortController.signal)) {
      vad.stop()
      micStream.getTracks().forEach((t) => t.stop())
      if (generationRef.current === generation) {
        vadRef.current = null
        if (streamRef.current === micStream) streamRef.current = null
      }
      return false
    }

    // 6. VAD監視を開始
    try {
      await vad.start()
    } catch (error: unknown) {
      console.error('VAD開始エラー:', error)
      vad.stop()
      micStream.getTracks().forEach((t) => t.stop())
      if (generationRef.current === generation) {
        if (vadRef.current === vad) vadRef.current = null
        if (streamRef.current === micStream) streamRef.current = null
        abortControllerRef.current = null
        transitionTo('idle')
      }
      return false
    }

    if (!isGenerationCurrent(generation, abortController.signal)) {
      vad.stop()
      micStream.getTracks().forEach((t) => t.stop())
      if (generationRef.current === generation) {
        vadRef.current = null
        if (streamRef.current === micStream) streamRef.current = null
      }
      return false
    }

    // 7. バックグラウンドタブ復帰時にAudioContextをresumeする
    const handleVisibility = (): void => {
      if (!document.hidden && vad.audioContextRef) {
        vad.audioContextRef.resume().catch(() => {
          // resume失敗は無視（ユーザージェスチャーが必要な場合等）
        })
      }
    }
    visibilityHandlerRef.current = handleVisibility
    document.addEventListener('visibilitychange', handleVisibility)
    return true
  }, [handleSpeechEnd, isGenerationCurrent, startRecording, transitionTo])

  // ========== stop ==========
  const stop = useCallback((): void => {
    generationRef.current += 1
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    stoppedRef.current = true
    isTransitioningRef.current = true

    // visibilitychange リスナーを解除
    if (visibilityHandlerRef.current) {
      document.removeEventListener('visibilitychange', visibilityHandlerRef.current)
      visibilityHandlerRef.current = null
    }

    // 最大録音タイムアウトをクリア
    if (maxRecordingTimerRef.current) {
      clearTimeout(maxRecordingTimerRef.current)
      maxRecordingTimerRef.current = null
    }

    // VADを停止
    vadRef.current?.stop()
    vadRef.current = null

    // MediaRecorderを停止
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      mediaRecorderRef.current.stop()
    }
    mediaRecorderRef.current = null
    chunksRef.current = []

    // 音声再生キューを停止
    audioQueueRef.current?.stop()
    audioQueueRef.current = null
    latencyTrackerRef.current?.cancel()
    latencyTrackerRef.current = null

    // MediaStreamを解放
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null

    // 状態をリセット
    setAmplitude(0)
    setVadEnergy(0)
    transitionTo('idle')
  }, [transitionTo])

  // ========== クリーンアップ（アンマウント時） ==========
  useEffect(() => {
    return (): void => {
      generationRef.current += 1
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      stoppedRef.current = true
      isTransitioningRef.current = true

      // visibilitychange リスナーを解除
      if (visibilityHandlerRef.current) {
        document.removeEventListener('visibilitychange', visibilityHandlerRef.current)
        visibilityHandlerRef.current = null
      }

      // 最大録音タイムアウトをクリア
      if (maxRecordingTimerRef.current) {
        clearTimeout(maxRecordingTimerRef.current)
        maxRecordingTimerRef.current = null
      }

      vadRef.current?.stop()
      vadRef.current = null

      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state === 'recording'
      ) {
        mediaRecorderRef.current.stop()
      }
      mediaRecorderRef.current = null
      chunksRef.current = []

      audioQueueRef.current?.stop()
      audioQueueRef.current = null
      latencyTrackerRef.current?.cancel()
      latencyTrackerRef.current = null

      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null

      setVadEnergy(0)
    }
  }, [])

  const isActive = state !== 'idle'

  return {
    state,
    isActive,
    emotion,
    amplitude,
    vadEnergy,
    messages,
    latency,
    start,
    stop,
  } as const
}
