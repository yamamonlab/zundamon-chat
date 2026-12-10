import { describe, expect, it } from 'vitest'
import { derivePetAnimationState, type PetAnimationStateInput } from './usePetAnimationState'

const healthyServices: PetAnimationStateInput['serviceStatus'] = {
  ollama: 'connected',
  voicevox: 'connected',
}

function input(overrides: Partial<PetAnimationStateInput> = {}): PetAnimationStateInput {
  return {
    conversationState: 'idle',
    serviceStatus: healthyServices,
    whisperConnected: true,
    ...overrides,
  }
}

describe('derivePetAnimationState', () => {
  it('returns failed whenever a required service is disconnected', () => {
    expect(derivePetAnimationState(input({
      serviceStatus: { ...healthyServices, ollama: 'disconnected' },
    }))).toBe('failed')

    expect(derivePetAnimationState(input({
      serviceStatus: { ...healthyServices, voicevox: 'disconnected' },
    }))).toBe('failed')

    expect(derivePetAnimationState(input({
      whisperConnected: false,
    }))).toBe('failed')
  })

  it('prioritizes failed over dragging', () => {
    expect(derivePetAnimationState(input({
      serviceStatus: { ...healthyServices, ollama: 'disconnected' },
      isDragging: true,
    }))).toBe('failed')
  })

  it('prioritizes dragging over speaking', () => {
    expect(derivePetAnimationState(input({
      conversationState: 'speaking',
      isDragging: true,
    }))).toBe('dragging')
  })

  it('prioritizes speaking over listening', () => {
    expect(derivePetAnimationState(input({
      conversationState: 'listening',
      isSpeaking: true,
    }))).toBe('speaking')
  })

  it('prioritizes listening over thinking', () => {
    expect(derivePetAnimationState(input({
      conversationState: 'listening',
      isThinking: true,
    }))).toBe('listening')
  })

  it('prioritizes thinking over waiting', () => {
    expect(derivePetAnimationState(input({
      conversationState: 'generating',
      isWaiting: true,
    }))).toBe('thinking')
  })

  it('keeps waiting, running, review, and idle fallback order stable', () => {
    expect(derivePetAnimationState(input({
      isWaiting: true,
      isRunning: true,
      isReviewing: true,
    }))).toBe('waiting')

    expect(derivePetAnimationState(input({
      isRunning: true,
      isReviewing: true,
    }))).toBe('running')

    expect(derivePetAnimationState(input({
      isReviewing: true,
    }))).toBe('review')

    expect(derivePetAnimationState(input())).toBe('idle')
  })

  it('treats minimized as a low-priority state above idle', () => {
    expect(derivePetAnimationState(input({
      isMinimized: true,
    }))).toBe('minimized')

    expect(derivePetAnimationState(input({
      isMinimized: true,
      isWaiting: true,
    }))).toBe('waiting')
  })

  it('does not accept emotion as part of the pet state derivation contract', () => {
    const withoutEmotion = derivePetAnimationState(input({
      conversationState: 'generating',
    }))

    const withExtraEmotion = derivePetAnimationState({
      ...input({ conversationState: 'generating' }),
      emotion: 'sad',
    } as PetAnimationStateInput)

    expect(withExtraEmotion).toBe(withoutEmotion)
    expect(withExtraEmotion).toBe('thinking')
  })
})
