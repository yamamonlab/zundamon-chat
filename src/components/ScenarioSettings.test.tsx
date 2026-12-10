import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ScenarioConfig } from '../services/scenario'
import { ScenarioSettings } from './ScenarioSettings'

const config: ScenarioConfig = {
  version: 1,
  enabled: true,
  templates: [{
    id: 'shape-up',
    title: 'シェイプアップ大作戦',
    triggers: ['業務を効率化したい', 'シェイプアップ大作戦'],
    response: '気合いと根性で、まず作戦会議を始めるのだ！',
    emotion: 'excited',
  }],
  fallbackResponse: 'その話は次の作戦会議で詰めるのだ！',
  fallbackEmotion: 'normal',
}

const renderSettings = (overrides: Partial<React.ComponentProps<typeof ScenarioSettings>> = {}) =>
  renderToStaticMarkup(<ScenarioSettings
    config={config}
    disabled={false}
    cursor={0}
    onSave={() => null}
    onReset={() => {}}
    {...overrides}
  />)

describe('ScenarioSettings', () => {
  it('renders the expandable scenario editor and current progress', () => {
    const html = renderSettings()

    expect(html).toContain('台本・固定セリフ')
    expect(html).toContain('シナリオ応答を有効にする')
    expect(html).toContain('呼びかけ例（1行1件）')
    expect(html).toContain('固定する返答')
    expect(html).toContain('進行: 1 / 1')
    expect(html).toContain('次のシナリオ: シェイプアップ大作戦')
    expect(html).toContain('台本に一致しないとき')
    expect(html).toContain('進行を先頭に戻す')
  })

  it('lets React escape editable scenario text in SSR output', () => {
    const html = renderSettings({
      config: {
        ...config,
        templates: [{
          ...config.templates[0],
          title: '<script>alert(1)</script>',
          response: '「>」& <b>をそのまま表示',
        }],
      },
    })

    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('「&gt;」&amp; &lt;b&gt;をそのまま表示')
  })

  it('disables every edit, save, and progress-reset control while active', () => {
    const html = renderSettings({ disabled: true })

    expect(html).toContain('disabled=""')
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain('data-scenario-disabled="true"')
    expect(html).toContain('保存')
    expect(html).toContain('進行を先頭に戻す')
  })

  it('shows the next scenario instead of stale completion text at a later cursor', () => {
    const html = renderSettings({ cursor: 1 })

    expect(html).toContain('進行: 1 / 1')
    expect(html).toContain('台本は最後まで進みました。再演は進行を先頭に戻してください。')
    expect(html).not.toContain('シェイプアップ大作戦</strong>')
  })
})
