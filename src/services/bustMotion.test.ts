import { describe, expect, it } from 'vitest'
import { resolveBustMotion } from './bustMotion'

// A two-pose switch, excessive rotation, or motion under reduced-motion
// is a regression. Bounds are design requirements, not computed by the resolver.
describe('continuous upper-body companion motion', () => {
  const sample = (timeMs: number, speaking = false, reducedMotion = false) =>
    resolveBustMotion({ timeMs, speaking, reducedMotion })

  it('provides many intermediate poses rather than two discrete states', () => {
    const poses = Array.from({ length: 60 }, (_, index) => sample(index * 16))
    expect(new Set(poses.map(pose => pose.headRotation)).size).toBeGreaterThanOrEqual(30)
  })

  it('stays bounded and continuous at animation-frame intervals', () => {
    for (const speaking of [false, true]) {
      let previous = sample(0, speaking)
      for (let time = 16; time <= 12000; time += 16) {
        const current = sample(time, speaking)
        expect(Math.abs(current.headRotation)).toBeLessThanOrEqual(2)
        expect(Math.abs(current.bodyY)).toBeLessThanOrEqual(3)
        expect(Math.abs(current.headRotation - previous.headRotation)).toBeLessThanOrEqual(0.15)
        expect(Math.abs(current.bodyY - previous.bodyY)).toBeLessThanOrEqual(0.15)
        previous = current
      }
    }
  })

  it('adds speaking motion instead of reusing idle poses unchanged', () => {
    const times = Array.from({ length: 60 }, (_, index) => index * 100)
    expect(times.some(time => {
      const speaking = sample(time, true)
      const idle = sample(time, false)
      return speaking.headRotation !== idle.headRotation || speaking.bodyY !== idle.bodyY
    })).toBe(true)
  })

  it('returns a neutral transform when motion is reduced', () => {
    for (const time of [0, 600, 3200]) {
      expect(sample(time, true, true)).toMatchObject({ headRotation: 0, bodyY: 0 })
    }
  })

  it('interpolates speech strength and clamps invalid inputs', () => {
    const at = (speaking: number, timeMs = 600) =>
      resolveBustMotion({ timeMs, speaking, reducedMotion: false })
    const idle = sample(600, false)
    const speech = sample(600, true)
    expect(at(0.5).bodyY).toBeCloseTo((idle.bodyY + speech.bodyY) / 2)
    expect(at(-1)).toEqual(idle)
    expect(at(2)).toEqual(speech)
    expect(at(Number.NaN)).toEqual(idle)
    expect(at(0, Number.NaN)).toEqual(sample(0))
  })
})
