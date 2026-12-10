import type { Emotion, PetAnimationState } from '../types'
import { getPetMotionProfile } from './petMotionProfiles'

export interface PetMotionFrame {
  row: ReturnType<typeof getPetMotionProfile>['motionRow']
  slot: number
  durationMs: number
  src: string
}

type MouthFrame = 'close' | 'open'

const mouthPatterns: Record<PetAnimationState, (mouthOpen: boolean) => MouthFrame[]> = {
  idle: () => ['close', 'close', 'close', 'open', 'close', 'close', 'close', 'close'],
  waiting: () => ['close', 'close', 'open', 'close', 'close', 'close', 'open', 'close'],
  listening: () => ['close', 'close', 'open', 'close', 'close', 'open', 'close', 'close'],
  thinking: () => ['close', 'close', 'open', 'close', 'close', 'open', 'close', 'close'],
  speaking: (mouthOpen) => {
    const first = mouthOpen ? 'open' : 'close'
    const second = mouthOpen ? 'close' : 'open'
    return [first, second, first, second, first, 'open', second, first]
  },
  running: () => ['open', 'close', 'open', 'close', 'open', 'close', 'open', 'close'],
  review: () => ['close', 'close', 'close', 'open', 'close', 'close', 'open', 'close'],
  failed: () => ['close', 'close', 'close', 'open', 'close', 'close', 'open', 'close'],
  waving: () => ['open', 'close', 'open', 'close', 'close', 'open', 'close', 'close'],
  jumping: () => ['open', 'close', 'open', 'close', 'open', 'close', 'close', 'close'],
  dragging: () => ['close', 'open', 'close', 'close', 'open', 'close', 'close', 'close'],
  minimized: () => ['close', 'close', 'close', 'close', 'open', 'close', 'close', 'close'],
}

function resolveEmotion(petState: PetAnimationState, emotion: Emotion): Emotion {
  if (petState === 'thinking') return 'thinking'
  if (petState === 'failed') return 'sad'
  if (petState === 'running' || petState === 'jumping') return 'excited'
  if (petState === 'waving') return 'happy'
  if (petState === 'review') return 'smug'
  return emotion
}

function getEmotionImageSrc(emotion: Emotion, mouthFrame: MouthFrame): string {
  if (emotion === 'normal') {
    return `/images/zundamon/mouth_${mouthFrame}.png`
  }

  return `/images/zundamon/${emotion}_${mouthFrame}.png`
}

export function getPetMotionFrameSequence(
  petState: PetAnimationState,
  emotion: Emotion,
  mouthOpen: boolean,
): PetMotionFrame[] {
  const profile = getPetMotionProfile(petState)
  const frameEmotion = resolveEmotion(petState, emotion)
  const pattern = mouthPatterns[petState](mouthOpen)

  return pattern.map((mouthFrame, slot) => ({
    row: profile.motionRow,
    slot,
    durationMs: profile.frameMs,
    src: getEmotionImageSrc(frameEmotion, mouthFrame),
  }))
}
