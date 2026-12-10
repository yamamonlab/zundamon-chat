import { motion, AnimatePresence } from 'framer-motion'
import { useCallback } from 'react'
import type { ChatMessage, ConversationState, Emotion, PetAnimationState, ServiceStatus } from '../types'
import { getPetMotionProfile } from '../services/petMotionProfiles'
import { usePetMotionFrame } from '../hooks/usePetMotionFrame'
import type { PetSkin } from '../services/petAtlas'
import { PetAtlasSprite } from './PetAtlasSprite'

/** Tauri APIの動的インポートをキャッシュ */
let cachedToggleMaximize: (() => Promise<void>) | null = null

async function getToggleMaximize(): Promise<(() => Promise<void>) | null> {
  if (cachedToggleMaximize) return cachedToggleMaximize
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    cachedToggleMaximize = async () => { await getCurrentWindow().toggleMaximize() }
    return cachedToggleMaximize
  } catch {
    return null
  }
}

interface ExpandedPanelProps {
  emotion: Emotion
  petState: PetAnimationState
  state: ConversationState
  amplitude: number
  vadEnergy: number
  messages: ChatMessage[]
  isActive: boolean
  onStart: () => Promise<void>
  onStop: () => void
  onMinimize: () => void
  dragHandleProps: { onPointerDown: (e: React.PointerEvent<HTMLElement>) => void }
  isPipSupported: boolean
  isPipOpen: boolean
  onPipOpen: () => Promise<void>
  onPipClose: () => void
  isTauri: boolean
  serviceStatus: ServiceStatus
  whisperConnected: boolean
  petSkin?: PetSkin
}

/** 状態に応じたバッジクラスを返す */
function getStatusBadgeClass(state: ConversationState): string {
  return `floating-expanded__status-badge status-badge--${state}`
}

/** 状態の表示テキスト */
function getStatusText(state: ConversationState): string {
  const labels: Record<ConversationState, string> = {
    idle: 'IDLE',
    listening: 'LISTENING',
    transcribing: 'RECOGNIZING',
    generating: 'THINKING',
    speaking: 'SPEAKING',
  }
  return labels[state]
}

function getPetStateText(petState: PetAnimationState): string {
  const labels: Record<PetAnimationState, string> = {
    idle: '待機',
    waiting: '待機',
    listening: '聞き取り',
    thinking: '思考',
    speaking: '発話',
    running: '実行',
    review: '確認',
    failed: '接続注意',
    waving: '挨拶',
    jumping: '反応',
    dragging: '移動',
    minimized: '小型',
  }
  return labels[petState]
}

function getEmotionText(emotion: Emotion): string {
  const labels: Record<Emotion, string> = {
    normal: 'NORMAL',
    happy: 'HAPPY',
    excited: 'EXCITED',
    angry: 'ANGRY',
    surprised: 'SURPRISED',
    thinking: 'THINKING',
    sad: 'SAD',
    smug: 'SMUG',
  }
  return labels[emotion]
}

function getServiceClass(isConnected: boolean): string {
  return [
    'floating-expanded__service-dot',
    isConnected ? 'floating-expanded__service-dot--ok' : 'floating-expanded__service-dot--ng',
  ].join(' ')
}

export function ExpandedPanel({
  emotion,
  petState,
  state,
  amplitude,
  vadEnergy,
  messages,
  isActive,
  onStart,
  onStop,
  onMinimize,
  dragHandleProps,
  isPipSupported,
  isPipOpen,
  onPipOpen,
  onPipClose,
  isTauri,
  serviceStatus,
  whisperConnected,
  petSkin = 'png',
}: ExpandedPanelProps) {
  // 最新のアシスタントメッセージを取得

  // Tauri最大化ハンドラ（キャッシュ付き）
  const handleDoubleClick = useCallback(async (): Promise<void> => {
    const toggle = await getToggleMaximize()
    if (toggle) await toggle()
  }, [])
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')
  const lastContent = lastAssistant?.content ?? ''
  const mouthOpen = amplitude > 0.08
  const voiceLevel = Math.min(Math.round(amplitude * 100), 100)
  const inputLevel = Math.min(Math.round(vadEnergy * 500), 100)
  const activityLevel = state === 'listening' ? inputLevel : voiceLevel
  const assistantPreview = lastContent || 'ずんだもんが待機中なのだ...'

  const motionProfile = getPetMotionProfile(petState)
  const activeFrame = usePetMotionFrame(petState, emotion, mouthOpen)
  const characterClassName = [
    'floating-expanded__character-img',
    `pet-state pet-state--${petState}`,
    motionProfile.cssClass,
    motionProfile.effectClass,
  ].join(' ')

  // PiPモードではアニメーションを無効化（CSSコピーでは動的keyframesが欠落するため）
  const animConfig = isPipOpen
    ? { initial: { opacity: 1, scale: 1 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 1, scale: 1 }, transition: { duration: 0 } }
    : { initial: { opacity: 0, scale: 0.85 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.85 }, transition: { duration: 0.2, ease: 'easeOut' as const } }

  const btnAnim = isPipOpen
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 1 }, transition: { duration: 0 } }
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.15 } }

  return (
    <motion.div
      className="floating-expanded"
      {...animConfig}
    >
      <div className="floating-expanded__ambient" />

      {/* ヘッダー（ドラッグハンドル） */}
      <div
        className="floating-expanded__header"
        {...dragHandleProps}
        onDoubleClick={isTauri ? handleDoubleClick : undefined}
      >
        <div className="floating-expanded__identity">
          <span className="floating-expanded__signal" />
          <div>
            <span className="floating-expanded__header-title">ZUNDAMON</span>
            <span className="floating-expanded__header-subtitle">{getPetStateText(petState)}</span>
          </div>
        </div>
        <div className="floating-expanded__window-actions">
          {isTauri && (
            <button
              className="floating-expanded__icon-btn"
              onClick={handleDoubleClick}
              title="最大化/復元"
            >
              &#x25A1;
            </button>
          )}
          <button
            className="floating-expanded__icon-btn"
            onClick={onMinimize}
            title="最小化"
          >
            &#x2193;
          </button>
        </div>
      </div>

      {/* キャラクター */}
      <div className="floating-expanded__character">
        <div className="floating-expanded__halo" />
        <div className="floating-expanded__orbit floating-expanded__orbit--outer" />
        <div className="floating-expanded__orbit floating-expanded__orbit--inner" />
        {petSkin === 'atlas-preview' ? (
          <PetAtlasSprite
            petState={petState}
            slot={activeFrame.slot}
            className={characterClassName}
            label="ずんだもん"
            motionRow={motionProfile.motionRow}
            intensity={motionProfile.intensity}
          />
        ) : (
          <img
            className={characterClassName}
            src={activeFrame.src}
            alt="ずんだもん"
            data-motion-row={motionProfile.motionRow}
            data-motion-slot={activeFrame.slot}
            data-motion-intensity={motionProfile.intensity}
            data-pet-skin="png"
            draggable={false}
          />
        )}
        <div className="floating-expanded__mood-chip">{getEmotionText(emotion)}</div>
      </div>

      <div className="floating-expanded__hud">
        <div className="floating-expanded__hud-row">
          <span className={getStatusBadgeClass(state)}>{getStatusText(state)}</span>
          <div className="floating-expanded__services" aria-label="Service status">
            <span className={getServiceClass(serviceStatus.ollama === 'connected')} title="Ollama" />
            <span className={getServiceClass(serviceStatus.voicevox === 'connected')} title="VOICEVOX" />
            <span className={getServiceClass(whisperConnected)} title="Whisper" />
          </div>
        </div>

        <div className="floating-expanded__meter-grid">
          <div className="floating-expanded__meter">
            <span>INPUT</span>
            <div className="floating-expanded__wave-bar">
              <div className="floating-expanded__wave-fill floating-expanded__wave-fill--input" style={{ width: `${inputLevel}%` }} />
            </div>
          </div>
          <div className="floating-expanded__meter">
            <span>VOICE</span>
            <div className="floating-expanded__wave-bar">
              <div className="floating-expanded__wave-fill floating-expanded__wave-fill--voice" style={{ width: `${voiceLevel}%` }} />
            </div>
          </div>
        </div>
        <div className="floating-expanded__activity" style={{ opacity: 0.3 + activityLevel / 160 }} />
      </div>

      {/* 最新メッセージ */}
      <div className={`floating-expanded__message ${!lastContent ? 'floating-expanded__message--empty' : ''}`}>
        {assistantPreview}
      </div>

      {/* コントロール */}
      <div className="floating-expanded__controls">
        <AnimatePresence mode="wait">
          {isActive ? (
            <motion.button
              key="stop"
              className="floating-expanded__btn floating-expanded__btn--stop"
              onClick={onStop}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              {...btnAnim}
            >
              ■ 停止
            </motion.button>
          ) : (
            <motion.button
              key="start"
              className="floating-expanded__btn floating-expanded__btn--start"
              onClick={onStart}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              {...btnAnim}
            >
              ▶ 会話する
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      {isPipSupported && !isTauri && (
        <div className="floating-expanded__controls">
          <button
            className="floating-expanded__btn floating-expanded__btn--pip"
            onClick={isPipOpen ? onPipClose : onPipOpen}
          >
            {isPipOpen ? '戻す' : 'PiP'}
          </button>
        </div>
      )}
    </motion.div>
  )
}
