import { describe, expect, it } from 'vitest'
import { deriveOllamaModelAvailability, parseOllamaModelTags } from './ollama'

describe('parseOllamaModelTags', () => {
  it('extracts model names from Ollama /api/tags responses', () => {
    expect(parseOllamaModelTags({
      models: [
        { name: 'gemma4:e2b-it-qat' },
        { model: 'gemma4:e4b-it-qat' },
        { name: 'gemma4:e2b-it-qat' },
        { name: '' },
      ],
    })).toEqual(['gemma4:e2b-it-qat', 'gemma4:e4b-it-qat'])
  })

  it('returns an empty list for malformed responses', () => {
    expect(parseOllamaModelTags(null)).toEqual([])
    expect(parseOllamaModelTags({ models: 'bad' })).toEqual([])
  })
})

describe('deriveOllamaModelAvailability', () => {
  it('compares installed tags with the fixed Gemma4 QAT model list', () => {
    expect(deriveOllamaModelAvailability(
      ['gemma4:e2b-it-qat', 'gemma4:12b-it-qat'],
      'gemma4:e4b-it-qat',
    )).toMatchObject({
      installedModels: ['gemma4:e2b-it-qat', 'gemma4:12b-it-qat'],
      missingModels: ['gemma4:e4b-it-qat'],
      selectedModelInstalled: false,
    })
  })
})
