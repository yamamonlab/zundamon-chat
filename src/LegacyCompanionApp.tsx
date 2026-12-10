import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { FloatingContainer } from './components/FloatingContainer'
import { ZundamonCharacter } from './components/ZundamonCharacter'
import { ChatInput } from './components/ChatInput'
import { MessageList } from './components/MessageList'
import { ReadinessPanel } from './components/ReadinessPanel'
import { StatusBar } from './components/StatusBar'
import { useOllama } from './hooks/useOllama'
import { useVoicevox } from './hooks/useVoicevox'
import { useVoiceInput } from './hooks/useVoiceInput'
import { useRealtimeConversation } from './hooks/useRealtimeConversation'
import { usePiPWindow } from './hooks/usePiPWindow'
import { useHotkeys } from './hooks/useHotkey'
import { useTauriBridge } from './hooks/useTauriBridge'
import { usePetAnimationState } from './hooks/usePetAnimationState'
import { deriveCommercialReadiness } from './services/commercialReadiness'
import { createMicrophonePermissionNotice } from './services/readinessNotices'
import { getNextPetSkin, resolvePetSkin } from './services/petAtlas'
import { deriveOllamaModelAvailability, getOllamaModelTags } from './services/ollama'
import type { OllamaModelAvailability } from './services/ollama'
import {
  requestNotificationPermission,
  startPeriodicGreetings,
  stopPeriodicGreetings,
  showZundamonNotification,
} from './services/notifications'
import type { ServiceStatus, ModelMode } from './types'
import type { ReadinessNotice } from './components/ReadinessPanel'
import { getNextModelMode, OLLAMA_MODELS, resolveModelMode } from './types'

import './App.css'

export default function LegacyCompanionApp() {
  // LLM モデル切替（hooks より前に定義が必要）
  const [modelMode, setModelMode] = useState<ModelMode>(() => {
    const saved = localStorage.getItem('zundamon-model-mode')
    return resolveModelMode(saved)
  })
  const [petSkin, setPetSkin] = useState(() => {
    const storedSkin = localStorage.getItem('zundamon-pet-skin')
    return resolvePetSkin(window.location.search, storedSkin)
  })
  const selectedModel = OLLAMA_MODELS[modelMode].model

  const { messages, isGenerating, sendMessage } = useOllama(selectedModel)
  const { isSpeaking, amplitude, speak, checkHealth: checkVoicevox } = useVoicevox()
  const { isListening, isTranscribing, startListening, stopListeningAndTranscribe, checkHealth: checkWhisper } = useVoiceInput()
  const {
    state: realtimeState,
    amplitude: realtimeAmplitude,
    emotion: realtimeEmotion,
    messages: realtimeMessages,
    vadEnergy,
    start: realtimeStart,
    stop: realtimeStop,
  } = useRealtimeConversation(selectedModel)

  // Tauri デスクトップブリッジ
  const tauri = useTauriBridge()

  const handleModelToggle = useCallback((): void => {
    setModelMode((prev) => {
      const next = getNextModelMode(prev)
      localStorage.setItem('zundamon-model-mode', next)
      return next
    })
  }, [])

  const handlePetSkinToggle = useCallback((): void => {
    setPetSkin((currentSkin) => {
      const nextSkin = getNextPetSkin(currentSkin)
      localStorage.setItem('zundamon-pet-skin', nextSkin)
      return nextSkin
    })
  }, [])

  const [serviceStatus, setServiceStatus] = useState<ServiceStatus>({
    ollama: 'checking',
    voicevox: 'checking',
  })
  const [ollamaModels, setOllamaModels] = useState<OllamaModelAvailability>(() =>
    deriveOllamaModelAvailability([], selectedModel),
  )

  // リアルタイム会話モード
  const [realtimeMode, setRealtimeMode] = useState(false)
  const [readinessNotice, setReadinessNotice] = useState<ReadinessNotice | null>(null)
  const [isStartingWhisper, setIsStartingWhisper] = useState(false)

  // 会話ループ制御（手動モード用）
  const [conversationMode, setConversationMode] = useState(false)

  // 起動時にサービス状態チェック
  useEffect(() => {
    const check = async (): Promise<void> => {
      const [ollamaTags, voicevoxOk] = await Promise.all([
        getOllamaModelTags().catch(() => null),
        checkVoicevox(),
      ])
      const ollamaOk = ollamaTags !== null
      setOllamaModels(deriveOllamaModelAvailability(ollamaTags ?? [], selectedModel))
      setServiceStatus({
        ollama: ollamaOk ? 'connected' : 'disconnected',
        voicevox: voicevoxOk ? 'connected' : 'disconnected',
      })
    }
    check()
    const interval = setInterval(check, 15000)
    return () => clearInterval(interval)
  }, [checkVoicevox, selectedModel])

  // AI応答完了後に自動で音声合成（1メッセージにつき1回のみ）
  const spokenIds = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (messages.length === 0 || isGenerating || isSpeaking) return
    const last = messages[messages.length - 1]
    if (last.role !== 'assistant' || !last.content) return
    if (spokenIds.current.has(last.id)) return

    spokenIds.current.add(last.id)
    speak(last.content).catch(() => {})
  }, [messages, isGenerating, isSpeaking, speak])

  // 会話ループ: AI発話完了後 + 会話モードON → 自動でマイクリスン再開
  useEffect(() => {
    if (!conversationMode) return
    if (isGenerating || isSpeaking || isListening || isTranscribing) return
    if (messages.length === 0) return

    const last = messages[messages.length - 1]
    if (last.role !== 'assistant') return

    void startListening().then((started) => {
      if (started) return
      setConversationMode(false)
      setReadinessNotice(createMicrophonePermissionNotice('manual'))
    })
  }, [conversationMode, isGenerating, isSpeaking, isListening, isTranscribing, messages, startListening])

  const handleSend = useCallback(async (text: string): Promise<void> => {
    await sendMessage(text)
  }, [sendMessage])

  // Whisperバックエンド接続状態
  const [whisperConnected, setWhisperConnected] = useState(false)
  const [whisperBackendLabel, setWhisperBackendLabel] = useState("unknown")
  const mediaRecorderSupported = typeof MediaRecorder !== 'undefined'

  const refreshWhisperHealth = useCallback(async (): Promise<void> => {
    const health = await checkWhisper()
    setWhisperConnected(health.connected)
    setWhisperBackendLabel(health.resolvedBackend)
  }, [checkWhisper])

  useEffect(() => {
    const check = async (): Promise<void> => {
      await refreshWhisperHealth()
    }
    check()
    const interval = setInterval(check, 5000)
    return () => clearInterval(interval)
  }, [refreshWhisperHealth])

  const handleStartWhisper = useCallback(async (): Promise<void> => {
    if (!tauri.isTauri) {
      setReadinessNotice({
        tone: 'warning',
        title: 'ブラウザ版では起動できません',
        message: '`make whisper` をターミナルで実行してください。',
      })
      return
    }

    setIsStartingWhisper(true)
    try {
      const message = await tauri.startWhisperBackend()
      setReadinessNotice({
        tone: 'info',
        title: 'Whisper起動をリクエストしました',
        message,
      })
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await refreshWhisperHealth()
    } catch (error) {
      setReadinessNotice({
        tone: 'danger',
        title: 'Whisperを起動できませんでした',
        message: error instanceof Error ? error.message : String(error),
      })
    } finally {
      setIsStartingWhisper(false)
    }
  }, [refreshWhisperHealth, tauri])

  const handleMicToggle = useCallback(async (): Promise<void> => {
    if (!mediaRecorderSupported) {
      setReadinessNotice({
        tone: 'warning',
        title: 'この環境ではマイク録音が使えません',
        message: 'ChromeなどMediaRecorder対応ブラウザ、またはTauriアプリで開いてください。',
      })
      return
    }
    if (serviceStatus.ollama !== 'connected') {
      setReadinessNotice({
        tone: 'danger',
        title: 'Ollamaが未接続です',
        message: 'AI応答を生成できません。Ollamaを起動してからもう一度試してください。',
      })
      return
    }
    if (!whisperConnected) {
      setReadinessNotice({
        tone: 'warning',
        title: 'Whisperが未接続です',
        message: tauri.isTauri
          ? 'Tauriの音声入力には、外部バックエンドを `make whisper` で起動してください。テキスト相談はこのまま使えます。'
          : '音声入力には `make whisper` または `make dev-all` が必要です。テキスト相談はこのまま使えます。',
      })
      return
    }
    if (isListening) {
      const text = await stopListeningAndTranscribe()
      if (text) {
        setConversationMode(true)
        await sendMessage(text)
      }
    } else {
      setConversationMode(true)
      const started = await startListening()
      if (!started) {
        setConversationMode(false)
        setReadinessNotice(createMicrophonePermissionNotice('manual'))
      } else {
        setReadinessNotice(null)
      }
    }
  }, [isListening, mediaRecorderSupported, serviceStatus.ollama, whisperConnected, stopListeningAndTranscribe, startListening, sendMessage, tauri.isTauri])

  const readiness = useMemo(() => deriveCommercialReadiness({
    ollama: serviceStatus.ollama,
    voicevox: serviceStatus.voicevox,
    whisperConnected,
    mediaRecorderSupported,
    isTauri: tauri.isTauri,
  }), [mediaRecorderSupported, serviceStatus.ollama, serviceStatus.voicevox, tauri.isTauri, whisperConnected])

  const isDisabled = isGenerating || isSpeaking || isTranscribing || !readiness.canTextChat
  const canStartWhisper = tauri.isTauri && import.meta.env.DEV

  // 通知権限リクエスト（初回のみ）
  useEffect(() => {
    requestNotificationPermission()
  }, [])

  // 定期挨拶（30分間隔・通知のみ）
  useEffect(() => {
    const timerId = startPeriodicGreetings((message) => {
      if (tauri.isTauri) {
        tauri.sendNotification('ずんだもん', message)
      } else {
        showZundamonNotification('ずんだもん', message)
      }
    })
    return () => stopPeriodicGreetings(timerId)
  }, [tauri])

  // PWA インストールプロンプト（UI実装時に有効化）
  // TODO: StatusBar等にインストールボタンを追加する際に state を復活させる
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [_installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const handler = (e: Event): void => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  // PiPモード
  const { pipContainer, isPipOpen, open: openPip, close: closePip, isSupported: isPipSupported } = usePiPWindow()

  // リアルタイムモード切替
  const handleRealtimeToggle = useCallback(async (): Promise<void> => {
    if (realtimeMode) {
      realtimeStop()
      setRealtimeMode(false)
    } else {
      if (!readiness.canVoiceChat) {
        setReadinessNotice({
          tone: readiness.canTextChat ? 'warning' : 'danger',
          title: readiness.canTextChat ? '音声会話は準備待ちです' : 'AI応答の準備ができていません',
          message: readiness.canTextChat
            ? 'Whisperとマイク環境を確認してください。テキスト相談はこのまま利用できます。'
            : 'Ollamaを起動してから、もう一度試してください。',
        })
        return
      }
      try {
        const started = await realtimeStart()
        if (!started) {
          setReadinessNotice(createMicrophonePermissionNotice('realtime'))
          setRealtimeMode(false)
          return
        }
        setReadinessNotice(null)
        setRealtimeMode(true)
        setConversationMode(false)
      } catch {
        setReadinessNotice(createMicrophonePermissionNotice('realtime'))
      }
    }
  }, [readiness.canTextChat, readiness.canVoiceChat, realtimeMode, realtimeStart, realtimeStop])

  // ショートカットキー
  const hotkeyConfigs = useMemo(() => [
    { key: 'mod+shift+z', callback: () => {
      if (isPipSupported && !tauri.isTauri) {
        if (isPipOpen) closePip()
        else openPip()
      }
    }, enabled: !realtimeMode },
    { key: 'mod+shift+m', callback: handleMicToggle, enabled: !realtimeMode && !isDisabled },
    { key: 'mod+shift+r', callback: handleRealtimeToggle },
  ], [isPipSupported, isPipOpen, openPip, closePip, realtimeMode, handleMicToggle, isDisabled, handleRealtimeToggle, tauri])

  useHotkeys(hotkeyConfigs)

  // Tauri グローバルショートカット（OS レベル）
  useEffect(() => {
    if (!tauri.isTauri) return
    const cleanup = tauri.onShortcutAction((action) => {
      if (action === 'mic') {
        handleMicToggle()
      } else if (action === 'realtime') {
        handleRealtimeToggle()
      }
    })
    return cleanup
  }, [tauri, handleMicToggle, handleRealtimeToggle])

  // 表示用の値を統合
  const displayAmplitude = realtimeMode ? realtimeAmplitude : amplitude
  const displayIsSpeaking = realtimeMode ? realtimeState === 'speaking' : isSpeaking
  const displayIsThinking = realtimeMode ? realtimeState === 'generating' : isGenerating
  const lastAssistantEmotion = messages.length > 0
    ? [...messages].reverse().find((m) => m.role === 'assistant')?.emotion ?? 'normal'
    : 'normal'
  const displayEmotion = realtimeMode ? realtimeEmotion : lastAssistantEmotion
  const displayMessages = realtimeMode ? realtimeMessages : messages
  const displayConversationState = realtimeMode ? realtimeState : 'idle'
  const mainPetState = usePetAnimationState({
    conversationState: displayConversationState,
    serviceStatus,
    whisperConnected,
    isSpeaking: displayIsSpeaking,
    isThinking: displayIsThinking,
    isWaiting: !realtimeMode && !displayIsSpeaking && !displayIsThinking,
  })

  // FloatingContainer の描画要素（PiP / in-tab 共通）
  const floatingElement = (
    <FloatingContainer
      emotion={displayEmotion}
      state={displayConversationState}
      serviceStatus={serviceStatus}
      whisperConnected={whisperConnected}
      amplitude={displayAmplitude}
      vadEnergy={vadEnergy}
      messages={displayMessages}
      isActive={realtimeMode}
      onStart={handleRealtimeToggle}
      onStop={handleRealtimeToggle}
      isPipSupported={isPipSupported}
      isPipOpen={isPipOpen}
      onPipOpen={openPip}
      onPipClose={closePip}
      isTauri={tauri.isTauri}
      petSkin={petSkin}
    />
  )

  return (
    <div className="floating-app">
      {/* 背景装飾 */}
      <div className="floating-app__bg-text">
        ずんだもん
      </div>

      {/* 常駐フローティングは、別画面作業用のPiPだけに出す */}
      {isPipOpen && pipContainer && createPortal(floatingElement, pipContainer)}

      {/* メイン作業面。通常時はここに立ち絵を置く。 */}
      <div className="app">
        <StatusBar
          status={serviceStatus}
          modelMode={modelMode}
          onModelToggle={handleModelToggle}
          ollamaModels={ollamaModels}
          isResidentSupported={isPipSupported && !tauri.isTauri}
          isResidentOpen={isPipOpen}
          onResidentToggle={isPipOpen ? closePip : openPip}
          petSkin={petSkin}
          onPetSkinToggle={handlePetSkinToggle}
        />
        <div className="app__main">
          <div className="app__character">
            <ZundamonCharacter
              amplitude={displayAmplitude}
              isSpeaking={displayIsSpeaking}
              isThinking={displayIsThinking}
              emotion={displayEmotion}
              petState={mainPetState}
              petSkin={petSkin}
            />
          </div>
          <div className="app__chat">
            <ReadinessPanel
              readiness={readiness}
              notice={readinessNotice}
              onStartRealtime={handleRealtimeToggle}
              isTauri={canStartWhisper}
              isStartingWhisper={canStartWhisper && isStartingWhisper}
              onStartWhisper={canStartWhisper ? handleStartWhisper : undefined}
            />
            <MessageList messages={displayMessages} />
            <ChatInput
              onSend={handleSend}
              disabled={realtimeMode || isDisabled}
              isListening={isListening}
              isTranscribing={isTranscribing}
              whisperConnected={whisperConnected}
              whisperBackendLabel={whisperBackendLabel}
              onMicToggle={handleMicToggle}
              onRealtimeToggle={handleRealtimeToggle}
              isRealtimeActive={realtimeMode}
              isRealtimeDisabled={!readiness.canVoiceChat}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
