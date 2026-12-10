import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ScenarioSettings } from './ScenarioSettings'
import { DEFAULT_SCENARIO_CONFIG } from '../services/scenario'

describe('keyword mode settings', () => {
  it('offers keyword selection with priority instructions instead of sequence progress', () => {
    const config = { ...DEFAULT_SCENARIO_CONFIG, mode: 'keyword' as const }
    const html = renderToStaticMarkup(<ScenarioSettings config={config} disabled={false}
      cursor={2} onSave={() => null} onReset={() => {}} />)
    expect(html).toContain('反応モード')
    expect(html).toContain('キーワード反応（順不同）')
    expect(html).toContain('反応キーワード（1行1件）')
    expect(html).toContain('一覧の上側を優先')
    expect(html).not.toContain('進行を先頭に戻す')
    expect(html).not.toContain('進行:')
  })

  it('disables the mode selector during a conversation', () => {
    const html = renderToStaticMarkup(<ScenarioSettings config={DEFAULT_SCENARIO_CONFIG} disabled
      cursor={0} onSave={() => null} onReset={() => {}} />)
    expect(html).toMatch(/<select[^>]*aria-label="反応モード"[^>]*disabled=""/)
  })
})
