import { describe, expect, it } from 'vitest'
import { resolvePortraitPose, portraitManifest } from './vtuberPortrait'

describe('VTuber portrait layers', () => {
  it('keeps the mouth closed without actual playback regardless of amplitude', () => {
    expect(resolvePortraitPose(false, 1, false).mouth).toBe('closed')
  })
  it('closes the mouth during silence and invalid amplitude', () => {
    for (const amplitude of [0, 0.04, Number.NaN, Infinity, -1]) {
      expect(resolvePortraitPose(true, amplitude, false).mouth).toBe('closed')
    }
  })
  it('allows independent blinking while speaking', () => {
    expect(resolvePortraitPose(true, 0.3, true)).toEqual({ mouth: 'open', eyes: 'closed' })
  })
  it('uses explicit rectangles inside the source sheet', () => {
    expect(portraitManifest.sheet.width).toBe(2172)
    for (const rect of Object.values(portraitManifest.frame_layout)) {
      expect(rect.x).toBeGreaterThanOrEqual(0)
      expect(rect.y).toBeGreaterThanOrEqual(0)
      expect(rect.x + rect.width).toBeLessThanOrEqual(2172)
      expect(rect.y + rect.height).toBeLessThanOrEqual(724)
    }
    for (const name of ['mouthOpen', 'eyesClosed'] as const) {
      const rect = portraitManifest.frame_layout[name]
      const anchor = portraitManifest.anchors[name]
      expect(anchor.x + rect.width).toBeLessThanOrEqual(640)
      expect(anchor.y + rect.height).toBeLessThanOrEqual(724)
    }
  })
})
