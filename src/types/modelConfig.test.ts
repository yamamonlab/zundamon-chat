import { describe, expect, it } from 'vitest'
import { getNextModelMode, OLLAMA_CONFIG, OLLAMA_MODELS, resolveModelMode } from './index'

describe('Ollama model configuration', () => {
  it('uses Gemma4 QAT tags for chat model modes', () => {
    expect(OLLAMA_MODELS.speed.model).toBe('gemma4:e2b-it-qat')
    expect(OLLAMA_MODELS.accuracy.model).toBe('gemma4:e4b-it-qat')
    expect(OLLAMA_MODELS.quality.model).toBe('gemma4:12b-it-qat')
    expect(OLLAMA_CONFIG.model).toBe(OLLAMA_MODELS.speed.model)
  })

  it('restores persisted QAT model modes and falls back to speed', () => {
    expect(resolveModelMode('speed')).toBe('speed')
    expect(resolveModelMode('accuracy')).toBe('accuracy')
    expect(resolveModelMode('quality')).toBe('quality')
    expect(resolveModelMode('legacy-model')).toBe('speed')
    expect(resolveModelMode(null)).toBe('speed')
  })

  it('cycles Speed to Accuracy to Quality for compact status bar controls', () => {
    expect(getNextModelMode('speed')).toBe('accuracy')
    expect(getNextModelMode('accuracy')).toBe('quality')
    expect(getNextModelMode('quality')).toBe('speed')
  })
})
