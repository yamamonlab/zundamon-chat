import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { StatusBar } from './StatusBar'

describe('StatusBar', () => {
  it('shows missing when the selected Ollama model is not installed', () => {
    const html = renderToStaticMarkup(
      <StatusBar
        status={{ ollama: 'connected', voicevox: 'connected' }}
        modelMode="accuracy"
        onModelToggle={() => {}}
        ollamaModels={{
          requiredModels: ['gemma4:e2b-it-qat', 'gemma4:e4b-it-qat', 'gemma4:12b-it-qat'],
          installedModels: ['gemma4:e2b-it-qat'],
          missingModels: ['gemma4:e4b-it-qat', 'gemma4:12b-it-qat'],
          selectedModelInstalled: false,
        }}
      />,
    )

    expect(html).toContain('🎯 精度 QAT (4B)')
    expect(html).toContain('未取得')
    expect(html).toContain('ollama pull gemma4:e4b-it-qat')
  })
})
