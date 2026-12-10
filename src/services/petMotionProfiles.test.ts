import { describe, expect, it } from 'vitest'
import { getPetMotionProfile } from './petMotionProfiles'

describe('getPetMotionProfile', () => {
  it('maps conversation states to atlas-ready motion rows', () => {
    expect(getPetMotionProfile('idle').motionRow).toBe('idle')
    expect(getPetMotionProfile('waiting').motionRow).toBe('idle')
    expect(getPetMotionProfile('listening').motionRow).toBe('listen')
    expect(getPetMotionProfile('thinking').motionRow).toBe('think')
    expect(getPetMotionProfile('speaking').motionRow).toBe('talk')
    expect(getPetMotionProfile('failed').motionRow).toBe('alert')
  })

  it('keeps frame counts and timing deterministic for future sprite atlases', () => {
    const speaking = getPetMotionProfile('speaking')

    expect(speaking.frames).toBe(8)
    expect(speaking.frameMs).toBe(90)
    expect(speaking.anchor).toBe('bottom-center')
  })

  it('uses richer CSS motion classes before a real atlas exists', () => {
    const dragging = getPetMotionProfile('dragging')

    expect(dragging.cssClass).toBe('pet-motion--dragging')
    expect(dragging.effectClass).toBe('pet-effect--none')
    expect(dragging.intensity).toBe('high')
  })
})
