import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import { resolveAppSurface } from './services/appSurface'
import { VtuberStage } from './components/VtuberStage'
import { ReadinessPanel } from './components/ReadinessPanel'
import { StatusBar } from './components/StatusBar'
import { ConversationSettings } from './components/ConversationSettings'
import { ScenarioSettings } from './components/ScenarioSettings'
import { useOllama } from './hooks/useOllama'
import { useVoicevox } from './hooks/useVoicevox'
import { useRealtimeConversation } from './hooks/useRealtimeConversation'
import { useScenario } from './hooks/useScenario'
import { deriveCommercialReadiness } from './services/commercialReadiness'
import { checkWhisperHealth } from './services/speechRecognition'
import { checkVoicevoxHealth } from './services/voicevox'
import { deriveOllamaModelAvailability, getOllamaModelTags } from './services/ollama'
import { DEFAULT_PERSONA_VARIANT, type PersonaVariant } from './services/persona'
import type { ServiceStatus, ModelMode, ConversationState } from './types'
import { getNextModelMode, OLLAMA_MODELS, resolveModelMode } from './types'
import './App.css'

const stateLabels: Record<ConversationState, string> = {
  idle: 'そばにいるのだ', listening: '聞いているのだ', transcribing: '言葉を受け取り中',
  generating: '考えているのだ', speaking: 'お話し中なのだ',
}

function useLocalServices(model: string) {
  const [status, setStatus] = useState<ServiceStatus>({ ollama: 'checking', voicevox: 'checking' })
  const [models, setModels] = useState(() => deriveOllamaModelAvailability([], model))
  const [whisper, setWhisper] = useState(false)
  useEffect(() => {
    let disposed = false
    let timer: ReturnType<typeof setTimeout>
    const refresh = async () => {
      const [tags, voicevox, speech] = await Promise.all([
        getOllamaModelTags().catch(() => null), checkVoicevoxHealth(), checkWhisperHealth(),
      ])
      if (disposed) return
      setModels(deriveOllamaModelAvailability(tags ?? [], model))
      setStatus({ ollama: tags ? 'connected' : 'disconnected', voicevox: voicevox ? 'connected' : 'disconnected' })
      setWhisper(speech.connected)
      timer = setTimeout(() => { void refresh() }, 15000)
    }
    void refresh()
    return () => { disposed = true; clearTimeout(timer) }
  }, [model])
  return { status, models, whisper }
}

const LegacyCompanionApp = lazy(() => import('./LegacyCompanionApp'))

export default function App() {
  if (resolveAppSurface('__TAURI_INTERNALS__' in window, window.location.search) === 'companion') {
    return <Suspense fallback={<p>常駐ビューを読み込み中…</p>}><LegacyCompanionApp /></Suspense>
  }
  return <WebApp />
}

function WebApp() {
  const persona: PersonaVariant = DEFAULT_PERSONA_VARIANT
  const [installedModel, setInstalledModel] = useState<string | null>(null)

  return <ConversationApp persona={persona}
    installedModel={installedModel} onInstalledModelChange={setInstalledModel} />
}

interface ConversationAppProps {
  persona: PersonaVariant
  installedModel: string | null
  onInstalledModelChange: (model: string | null) => void
}

function ConversationApp({ persona, installedModel, onInstalledModelChange }: ConversationAppProps) {
  const [modelMode, setModelMode] = useState<ModelMode>(() => {
    try { return resolveModelMode(localStorage.getItem('zundamon-model-mode')) } catch { return resolveModelMode(null) }
  })
  const [thinkingEnabled, setThinkingEnabled] = useState(() => {
    try { return localStorage.getItem('zundamon-thinking-enabled') === 'true' } catch { return false }
  })
  const model = installedModel ?? OLLAMA_MODELS[modelMode].model
  const services = useLocalServices(model)
  const scenario = useScenario(model)
  const responseStream = scenario.stream
  const manual = useOllama(model, thinkingEnabled, persona, responseStream)
  const voice = useVoicevox()
  const realtime = useRealtimeConversation(model, thinkingEnabled, persona, responseStream)
  const { speak, stop: stopVoice } = voice
  const { stop: stopManual } = manual
  const { stop: stopRealtime } = realtime
  const [active, setActive] = useState(false)
  const [starting, setStarting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const autoSpeak = useRef(false)
  const startGeneration = useRef(0)
  const readiness = deriveCommercialReadiness({
    ollama: services.status.ollama,
    selectedModelInstalled: services.models.selectedModelInstalled,
    voicevox: services.status.voicevox,
    whisperConnected: services.whisper,
    mediaRecorderSupported: typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia),
  })
  const busy = manual.isGenerating || voice.isSpeaking || voice.isSynthesizing

  useEffect(() => {
    if (!autoSpeak.current || manual.isGenerating || active) return
    const last = manual.messages[manual.messages.length - 1]
    if (!last || last.role !== 'assistant' || !last.content) return
    autoSpeak.current = false
    if (readiness.canVoiceOutput) {
      void speak(last.content).catch(() => setNotice('音声を再生できませんでした。応答は「会話の履歴」で確認できます。'))
    }
  }, [manual.messages, manual.isGenerating, active, readiness.canVoiceOutput, speak])

  const stop = useCallback(() => {
    startGeneration.current += 1
    autoSpeak.current = false
    stopManual()
    stopVoice()
    stopRealtime()
    setActive(false)
    setStarting(false)
  }, [stopManual, stopVoice, stopRealtime])

  const toggleVoice = async () => {
    if (active) { stop(); return }
    if (busy || starting || !readiness.canVoiceChat) return
    autoSpeak.current = false
    voice.stop()
    const generation = ++startGeneration.current
    setStarting(true)
    setNotice(null)
    try {
      const started = await realtime.start()
      if (generation !== startGeneration.current) return
      setActive(started)
      if (!started) setNotice('マイクを使えませんでした。ブラウザのマイク権限を確認してください。')
    } catch {
      if (generation === startGeneration.current) {
        stop()
        setNotice('音声会話を開始できませんでした。接続とマイク権限を確認してください。')
      }
    } finally {
      if (generation === startGeneration.current) setStarting(false)
    }
  }

  const send = (text: string) => {
    if (busy || active || starting || !readiness.canTextChat) return
    autoSpeak.current = true
    setNotice(null)
    void manual.sendMessage(text)
  }
  const toggleModel = () => {
    if (busy || active || starting) { setNotice('モデルの変更は会話を止めてから行ってください。'); return }
    setModelMode((previous) => {
      const next = getNextModelMode(previous)
      try { localStorage.setItem('zundamon-model-mode', next) } catch { /* Optional persistence. */ }
      return next
    })
    onInstalledModelChange(null)
  }
  const messages = [...manual.messages, ...realtime.messages].sort((a, b) => a.timestamp - b.timestamp)
  const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant')
  const speaking = active ? realtime.state === 'speaking' : voice.isSpeaking
  const thinking = active ? realtime.state === 'generating' || realtime.state === 'transcribing' : manual.isGenerating || voice.isSynthesizing
  const idleStatus = stateLabels.idle
  const status = active ? stateLabels[realtime.state] : speaking ? stateLabels.speaking : thinking ? stateLabels.generating : idleStatus
  return <VtuberStage
    persona={persona}
    amplitude={active ? realtime.amplitude : voice.amplitude}
    isSpeaking={speaking} isThinking={thinking}
    emotion={active ? realtime.emotion : lastAssistant?.emotion ?? 'normal'}
    messages={messages} status={status}
    active={active} busy={busy || (active && realtime.state !== 'listening')} starting={starting}
    canText={readiness.canTextChat} canVoice={readiness.canVoiceChat} notice={notice}
    onSend={send} onVoice={() => { void toggleVoice() }} onStop={stop}
    settings={<>
      <ScenarioSettings config={scenario.config}
        cursor={scenario.cursor} disabled={busy || active || starting}
        onSave={scenario.save} onReset={scenario.reset} />
      <StatusBar status={services.status} modelMode={modelMode} onModelToggle={toggleModel} ollamaModels={services.models} selectedModel={model} />
      <label className="stage-model-select">実行モデル
        <select value={model} disabled={busy || active || starting}
          onChange={(event) => onInstalledModelChange(event.target.value)}>
          <option value={OLLAMA_MODELS[modelMode].model}>{OLLAMA_MODELS[modelMode].model}（標準）</option>
          {services.models.installedModels.filter((name) => name !== OLLAMA_MODELS[modelMode].model).map((name) =>
            <option key={name} value={name}>{name}（取得済み）</option>)}
        </select>
      </label>
      <ConversationSettings thinkingEnabled={thinkingEnabled} disabled={busy || active || starting}
        latency={realtime.latency} onThinkingChange={(enabled) => {
          if (busy || active || starting) return
          setThinkingEnabled(enabled)
          try { localStorage.setItem('zundamon-thinking-enabled', String(enabled)) } catch { /* Optional persistence. */ }
        }} />
      <ReadinessPanel readiness={readiness} onStartRealtime={toggleVoice} />
    </>}
  />
}
