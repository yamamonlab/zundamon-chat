import { useState, useCallback, useEffect, useRef } from 'react'
import { AnimatePresence } from 'framer-motion'
import { useFloatingPosition } from '../hooks/useFloatingPosition'
import { usePetAnimationState } from '../hooks/usePetAnimationState'
import { MiniZundamon } from './MiniZundamon'
import { ExpandedPanel } from './ExpandedPanel'
import { PetDebugOverlay } from './PetDebugOverlay'
import type { ChatMessage, ConversationState, Emotion, ServiceStatus } from '../types'
import type { PetSkin } from '../services/petAtlas'

interface FloatingContainerProps {
  emotion: Emotion
  state: ConversationState
  serviceStatus: ServiceStatus
  whisperConnected: boolean
  amplitude: number
  vadEnergy: number
  messages: ChatMessage[]
  isActive: boolean
  onStart: () => Promise<void>
  onStop: () => void
  isPipSupported: boolean
  isPipOpen: boolean
  onPipOpen: () => Promise<void>
  onPipClose: () => void
  isTauri: boolean
  petSkin?: PetSkin
}

function shouldStartMinimized(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(max-width: 700px)').matches
}

export function FloatingContainer({
  emotion,
  state,
  serviceStatus,
  whisperConnected,
  amplitude,
  vadEnergy,
  messages,
  isActive,
  onStart,
  onStop,
  isPipSupported,
  isPipOpen,
  onPipOpen,
  onPipClose,
  isTauri,
  petSkin = 'png',
}: FloatingContainerProps) {
  const [isMinimized, setIsMinimized] = useState(shouldStartMinimized)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const { position, isDragging, wasDrag, constrainToViewport, dragHandleProps } = useFloatingPosition()

  // PiPモード時は常に展開状態（isMinimized を強制的に false 扱いにする）
  const effectiveIsMinimized = isPipOpen ? false : isMinimized

  const handleExpand = useCallback((): void => {
    if (wasDrag()) return
    setIsMinimized(false)
  }, [wasDrag])

  const handleMinimize = useCallback((): void => {
    setIsMinimized(true)
  }, [])

  const className = [
    'floating-container',
    isDragging ? 'floating-container--dragging' : '',
    isPipOpen ? 'floating-container--pip' : '',
  ].filter(Boolean).join(' ')

  const isListening = state === 'listening'
  const petState = usePetAnimationState({
    conversationState: state,
    serviceStatus,
    whisperConnected,
    isDragging,
    isSpeaking: state === 'speaking',
    isThinking: state === 'generating',
    isWaiting: !effectiveIsMinimized && !isActive,
    isMinimized: effectiveIsMinimized,
  })

  useEffect(() => {
    if (isPipOpen) return
    const frameId = window.requestAnimationFrame(() => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      constrainToViewport(rect.width, rect.height)
    })
    return () => window.cancelAnimationFrame(frameId)
  }, [constrainToViewport, effectiveIsMinimized, isPipOpen])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 700px)')
    const minimizeForMobile = (): void => {
      if (mediaQuery.matches) setIsMinimized(true)
    }

    minimizeForMobile()
    mediaQuery.addEventListener('change', minimizeForMobile)
    return () => mediaQuery.removeEventListener('change', minimizeForMobile)
  }, [])

  useEffect(() => {
    if (isPipOpen) return
    const handleResize = (): void => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      constrainToViewport(rect.width, rect.height)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [constrainToViewport, isPipOpen])

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        left: isPipOpen ? 0 : position.x,
        top: isPipOpen ? 0 : position.y,
      }}
    >
      <AnimatePresence mode="wait">
        {effectiveIsMinimized ? (
          <MiniZundamon
            key="mini"
            emotion={emotion}
            petState={petState}
            isActive={isActive}
            isListening={isListening}
            onClick={handleExpand}
            dragHandleProps={dragHandleProps}
          />
        ) : (
          <ExpandedPanel
            key="expanded"
            emotion={emotion}
            petState={petState}
            state={state}
            amplitude={amplitude}
            vadEnergy={vadEnergy}
            messages={messages}
            isActive={isActive}
            onStart={onStart}
            onStop={onStop}
            onMinimize={handleMinimize}
            dragHandleProps={dragHandleProps}
            isPipSupported={isPipSupported}
            isPipOpen={isPipOpen}
            onPipOpen={onPipOpen}
            onPipClose={onPipClose}
            isTauri={isTauri}
            serviceStatus={serviceStatus}
            whisperConnected={whisperConnected}
            petSkin={petSkin}
          />
        )}
      </AnimatePresence>
      <PetDebugOverlay
        petState={petState}
        emotion={emotion}
        voicePlaybackState={state === 'speaking' ? 'speaking' : 'idle'}
        realtimeConversationState={state}
        serviceStatus={serviceStatus}
        whisperConnected={whisperConnected}
        isMinimized={effectiveIsMinimized}
        isDragging={isDragging}
      />
    </div>
  )
}
