import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { BustExpressionLayer } from './BustExpressionLayer'
import { resolveBustExpression } from '../services/bustExpression'

describe('rendered expression columns', () => {
  it.each([
    [false, false, 0], [true, false, 280], [false, true, 560], [true, true, 840],
  ] as const)('renders speaking=%s blink=%s at x=%s', (isSpeaking, blink, x) => {
    const pose = resolveBustExpression({ emotion: 'angry', isSpeaking, amplitude: 0.3, blink })
    const html = renderToStaticMarkup(<BustExpressionLayer pose={pose} />)
    expect(html).toContain(`viewBox="${x} 380 280 190"`)
    expect(html).toContain('x="180" y="235"')
    expect(html).toContain('/images/zundamon/vtuber/expressions-v5/faces.png')
  })
})
