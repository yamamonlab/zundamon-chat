import { describe, expect, it } from 'vitest'
import type { Emotion } from '../types'
import { resolveBustExpression } from './bustExpression'

// Regression targets: ignored emotion, swapped expressions, or emotion changes
// that force the mouth open or prevent an independent blink.
describe('upper-body emotional expression selection', () => {
  it('falls back to normal for an unknown runtime emotion', () => {
    expect(resolveBustExpression({
      emotion: 'unknown' as Emotion, isSpeaking: false, amplitude: 0, blink: false,
    })).toMatchObject({ expression: 'normal', x: 0, y: 0 })
  })
  it.each([
    ['normal', 'normal'], ['happy', 'happy'], ['angry', 'angry'],
    ['sad', 'sad'], ['excited', 'fun'], ['smug', 'happy'],
    ['thinking', 'normal'], ['surprised', 'normal'],
  ] as const)('maps %s to %s', (emotion, expression) => {
    expect(resolveBustExpression({ emotion, isSpeaking: false, amplitude: 1, blink: false }))
      .toMatchObject({ expression, mouth: 'closed', eyes: 'open' })
  })

  it.each(['normal', 'happy', 'angry', 'sad', 'excited', 'surprised', 'thinking', 'smug'] as Emotion[])(
    'keeps speech and blinking independent for %s', emotion => {
      expect(resolveBustExpression({ emotion, isSpeaking: true, amplitude: 0.3, blink: true }))
        .toMatchObject({ mouth: 'open', eyes: 'closed' })
      expect(resolveBustExpression({ emotion, isSpeaking: true, amplitude: 0, blink: true }))
        .toMatchObject({ mouth: 'closed', eyes: 'closed' })
    },
  )

  it.each([Number.NaN, Infinity, -1])('closes the mouth for invalid amplitude %s', amplitude => {
    expect(resolveBustExpression({ emotion: 'happy', isSpeaking: true, amplitude, blink: false }))
      .toMatchObject({ mouth: 'closed' })
  })
})
