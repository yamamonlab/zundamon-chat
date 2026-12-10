import { useEffect, useMemo, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { Emotion, PetAnimationState } from '../types'
import { getPetMotionFrameSequence, type PetMotionFrame } from '../services/petMotionFrames'

export function usePetMotionFrame(
  petState: PetAnimationState,
  emotion: Emotion,
  mouthOpen: boolean,
  enabled = true,
): PetMotionFrame {
  const reduceMotion = useReducedMotion()
  const [slot, setSlot] = useState(0)
  const sequence = useMemo(
    () => getPetMotionFrameSequence(petState, emotion, mouthOpen),
    [emotion, mouthOpen, petState],
  )
  const shouldAnimate = enabled && !reduceMotion && sequence.length > 1

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new sequence starts at frame zero.
    setSlot(0)
  }, [sequence])

  useEffect(() => {
    if (!shouldAnimate) return undefined

    const activeFrame = sequence[slot] ?? sequence[0]
    const timeout = window.setTimeout(() => {
      setSlot((currentSlot) => (currentSlot + 1) % sequence.length)
    }, activeFrame.durationMs)

    return () => window.clearTimeout(timeout)
  }, [sequence, shouldAnimate, slot])

  if (!shouldAnimate) {
    return sequence[0]
  }

  return sequence[slot] ?? sequence[0]
}
