import { useMemo } from 'react'
import type { ConversationState, PetAnimationState, ServiceStatus } from '../types'

export interface PetAnimationStateInput {
  conversationState: ConversationState
  serviceStatus: ServiceStatus
  whisperConnected: boolean
  isDragging?: boolean
  isSpeaking?: boolean
  isThinking?: boolean
  isWaiting?: boolean
  isRunning?: boolean
  isReviewing?: boolean
  isWaving?: boolean
  isJumping?: boolean
  isMinimized?: boolean
}

function hasFailedService(
  serviceStatus: ServiceStatus,
  whisperConnected: boolean,
): boolean {
  return (
    serviceStatus.ollama === 'disconnected' ||
    serviceStatus.voicevox === 'disconnected' ||
    whisperConnected === false
  )
}

export function derivePetAnimationState({
  conversationState,
  serviceStatus,
  whisperConnected,
  isDragging = false,
  isSpeaking = false,
  isThinking = false,
  isWaiting = false,
  isRunning = false,
  isReviewing = false,
  isWaving = false,
  isJumping = false,
  isMinimized = false,
}: PetAnimationStateInput): PetAnimationState {
  if (hasFailedService(serviceStatus, whisperConnected)) return 'failed'
  if (isDragging) return 'dragging'
  if (conversationState === 'speaking' || isSpeaking) return 'speaking'
  if (conversationState === 'listening') return 'listening'
  if (conversationState === 'generating' || isThinking) return 'thinking'
  if (isWaiting || conversationState === 'transcribing') return 'waiting'
  if (isRunning) return 'running'
  if (isReviewing) return 'review'
  if (isWaving) return 'waving'
  if (isJumping) return 'jumping'
  if (isMinimized) return 'minimized'
  return 'idle'
}

export function usePetAnimationState(input: PetAnimationStateInput): PetAnimationState {
  // Keep primitive dependencies to avoid recomputing for unrelated input object identity changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the dependency list intentionally mirrors derivePetAnimationState fields.
  return useMemo(() => derivePetAnimationState(input), [
    input.conversationState,
    input.serviceStatus,
    input.whisperConnected,
    input.isDragging,
    input.isSpeaking,
    input.isThinking,
    input.isWaiting,
    input.isRunning,
    input.isReviewing,
    input.isWaving,
    input.isJumping,
    input.isMinimized,
  ])
}
