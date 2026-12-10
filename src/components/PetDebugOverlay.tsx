import type { ConversationState, Emotion, PetAnimationState, ServiceStatus } from '../types'

interface PetDebugOverlayProps {
  petState: PetAnimationState
  emotion: Emotion
  voicePlaybackState: 'idle' | 'speaking'
  realtimeConversationState: ConversationState
  serviceStatus: ServiceStatus
  whisperConnected: boolean
  isMinimized: boolean
  isDragging: boolean
}

function formatServiceStatus(
  serviceStatus: ServiceStatus,
  whisperConnected: boolean,
): string {
  return [
    `ollama:${serviceStatus.ollama}`,
    `voicevox:${serviceStatus.voicevox}`,
    `whisper:${whisperConnected ? 'connected' : 'disconnected'}`,
  ].join(' / ')
}

export function PetDebugOverlay({
  petState,
  emotion,
  voicePlaybackState,
  realtimeConversationState,
  serviceStatus,
  whisperConnected,
  isMinimized,
  isDragging,
}: PetDebugOverlayProps) {
  if (!import.meta.env.DEV) return null

  return (
    <div className="pet-debug-overlay" aria-label="Pet animation debug state">
      <div><span>pet</span>{petState}</div>
      <div><span>emotion</span>{emotion}</div>
      <div><span>voice</span>{voicePlaybackState}</div>
      <div><span>realtime</span>{realtimeConversationState}</div>
      <div><span>services</span>{formatServiceStatus(serviceStatus, whisperConnected)}</div>
      <div><span>minimized</span>{isMinimized ? 'true' : 'false'}</div>
      <div><span>dragging</span>{isDragging ? 'true' : 'false'}</div>
    </div>
  )
}
