import { describe, expect, it } from 'vitest'
import type { Emotion } from '../types'
import { resolveFullBodyFrame } from './fullBodyPortrait'

// Independent atlas contract: swapping emotion rows, opening the mouth without
// playback, or advancing poses under reduced motion must break these tests.
describe('AI Companion full-body sprite selection', () => {
  const frame = (emotion: Emotion, overrides = {}) => resolveFullBodyFrame({
    emotion, isSpeaking: false, amplitude: 0, poseIndex: 0,
    reducedMotion: false, ...overrides,
  })

  it.each([
    ['normal', 0], ['happy', 768], ['angry', 1536], ['sad', 2304],
    ['excited', 3072], ['thinking', 0], ['surprised', 0], ['smug', 768],
  ] as const)('maps %s to the intended emotion row', (emotion, y) => {
    expect(frame(emotion)).toMatchObject({ x: 0, y, width: 512, height: 768 })
  })

  it('selects the second pose independently of the mouth', () => {
    expect(frame('happy', { poseIndex: 1 })).toMatchObject({ x: 1024, y: 768 })
  })

  it('opens the mouth only during audible playback', () => {
    expect(frame('excited', { poseIndex: 1, isSpeaking: true, amplitude: 0.3 }))
      .toMatchObject({ x: 1536, y: 3072 })
    expect(frame('excited', { poseIndex: 1, amplitude: 1 }))
      .toMatchObject({ x: 1024, y: 3072 })
  })

  it.each([0, 0.04, -1, Number.NaN, Infinity])('keeps silent or invalid amplitude %s closed', amplitude => {
    expect(frame('normal', { isSpeaking: true, amplitude })).toMatchObject({ x: 0 })
  })

  it('freezes body motion but preserves speech cues under reduced motion', () => {
    expect(frame('angry', { reducedMotion: true, poseIndex: 1, isSpeaking: true, amplitude: 0.3 }))
      .toMatchObject({ x: 512, y: 1536 })
  })
})
