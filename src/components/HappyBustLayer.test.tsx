import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HappyBustLayer } from './HappyBustLayer'

describe('complete happy bust states', () => {
  it.each([
    ['open', 'closed', 0], ['open', 'open', 640],
    ['closed', 'closed', 1280], ['closed', 'open', 1920],
  ] as const)('eyes %s mouth %s selects column at %s', (eyes, mouth, x) => {
    const html = renderToStaticMarkup(<HappyBustLayer eyes={eyes} mouth={mouth} />)
    expect(html).toContain(`viewBox="${x} 0 640 724"`)
    expect(html).toContain('/images/zundamon/vtuber/expressions-v5/happy-bust.png')
    expect(html.match(/<image\b/g)).toHaveLength(1)
  })
})
