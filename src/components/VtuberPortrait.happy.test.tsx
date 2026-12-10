import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { VtuberPortrait } from './VtuberPortrait'

describe('happy portrait replacement', () => {
  // Regression: rendering the old face behind a new bust duplicates features.
  it.each(['happy', 'smug'] as const)('%s never layers the old face underneath', emotion => {
    const html = renderToStaticMarkup(
      <VtuberPortrait emotion={emotion} amplitude={0} isSpeaking={false} />,
    )
    expect(html).not.toContain('portrait-sheet-v1.png')
    expect(html).not.toContain('data-testid="expression-layer"')
    expect(html.match(/<image\b/g)).toHaveLength(1)
    expect(html).toContain('/images/zundamon/vtuber/expressions-v5/happy-bust.png')
    expect(html).toContain('data-portrait-mode="full-bust"')
  })

  it('keeps the existing normal portrait available', () => {
    const html = renderToStaticMarkup(
      <VtuberPortrait emotion="normal" amplitude={0} isSpeaking={false} />,
    )
    expect(html).toContain('portrait-sheet-v1.png')
    expect(html).toContain('data-testid="expression-layer"')
  })
})
