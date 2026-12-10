import { describe, expect, it } from 'vitest'
import { createSentenceChunker } from './sentenceChunker'

describe('createSentenceChunker', () => {
  it('returns complete sentences and keeps the unfinished remainder', () => {
    const chunker = createSentenceChunker()

    expect(chunker.feed('')).toBeNull()
    expect(chunker.feed('これは')).toBeNull()
    expect(chunker.feed('一文目です。次の文')).toBe('これは一文目です。')
    expect(chunker.flush()).toBe('次の文')
    expect(chunker.flush()).toBeNull()
  })

  it.each(['。', '！', '？', '…', '!', '?', '\n'])('recognizes %j as a sentence boundary', (boundary) => {
    const chunker = createSentenceChunker()

    expect(chunker.feed(`文${boundary}`)).toBe(`文${boundary}`)
  })

  it('keeps the leading emotion tag with the first sentence only', () => {
    const chunker = createSentenceChunker()

    expect(chunker.feed('[emotion:happy]元気なのだ。次も話すのだ。')).toBe('[emotion:happy]元気なのだ。')
    expect(chunker.feed('')).toBe('次も話すのだ。')
  })

  it('force-splits long text at the last soft boundary', () => {
    const chunker = createSentenceChunker()
    const prefix = 'あ'.repeat(80)

    expect(chunker.feed(`${prefix} つづき`)).toBe(`${prefix} `)
    expect(chunker.flush()).toBe('つづき')
  })

  it('force-splits at the maximum length when no soft boundary exists', () => {
    const chunker = createSentenceChunker()
    const text = 'あ'.repeat(81)

    expect(chunker.feed(text)).toBe('あ'.repeat(80))
    expect(chunker.flush()).toBe('あ')
  })
})
