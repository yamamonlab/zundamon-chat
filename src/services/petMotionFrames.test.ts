import { describe, expect, it } from 'vitest'
import { getPetMotionFrameSequence } from './petMotionFrames'

describe('getPetMotionFrameSequence', () => {
  it('returns an 8-slot talking sequence that starts from the current mouth state', () => {
    const openSequence = getPetMotionFrameSequence('speaking', 'happy', true)
    const closedSequence = getPetMotionFrameSequence('speaking', 'happy', false)

    expect(openSequence).toHaveLength(8)
    expect(openSequence[0]).toMatchObject({
      row: 'talk',
      slot: 0,
      durationMs: 90,
      src: '/images/zundamon/happy_open.png',
    })
    expect(closedSequence[0].src).toBe('/images/zundamon/happy_close.png')
    expect(new Set(openSequence.map((frame) => frame.src))).toEqual(new Set([
      '/images/zundamon/happy_close.png',
      '/images/zundamon/happy_open.png',
    ]))
  })

  it('prefers thinking frames regardless of the previous emotion', () => {
    const sequence = getPetMotionFrameSequence('thinking', 'excited', false)

    expect(sequence).toHaveLength(8)
    expect(sequence[0]).toMatchObject({
      row: 'think',
      src: '/images/zundamon/thinking_close.png',
    })
    expect(sequence.some((frame) => frame.src === '/images/zundamon/thinking_open.png')).toBe(true)
  })

  it('uses a stable alert fallback for failed service states', () => {
    const sequence = getPetMotionFrameSequence('failed', 'normal', false)

    expect(sequence).toHaveLength(8)
    expect(sequence.every((frame) => frame.row === 'alert')).toBe(true)
    expect(sequence[0].src).toBe('/images/zundamon/sad_close.png')
    expect(sequence.some((frame) => frame.src === '/images/zundamon/sad_open.png')).toBe(true)
  })

  it('keeps the current emotion identity while listening', () => {
    const sequence = getPetMotionFrameSequence('listening', 'surprised', false)

    expect(sequence).toHaveLength(8)
    expect(sequence.every((frame) => frame.src.startsWith('/images/zundamon/surprised_'))).toBe(true)
    expect(sequence.map((frame) => frame.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })

  it('covers every deterministic motion pattern and state emotion override', () => {
    const states = [
      'idle', 'waiting', 'listening', 'thinking', 'speaking', 'running',
      'review', 'failed', 'waving', 'jumping', 'dragging', 'minimized',
    ] as const

    for (const state of states) {
      const sequence = getPetMotionFrameSequence(state, 'normal', state === 'speaking')
      expect(sequence).toHaveLength(8)
      expect(sequence.map((frame) => frame.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    }

    expect(getPetMotionFrameSequence('running', 'sad', false)[0].src).toBe('/images/zundamon/excited_open.png')
    expect(getPetMotionFrameSequence('jumping', 'sad', false)[0].src).toBe('/images/zundamon/excited_open.png')
    expect(getPetMotionFrameSequence('waving', 'sad', false)[0].src).toBe('/images/zundamon/happy_open.png')
    expect(getPetMotionFrameSequence('review', 'sad', false)[0].src).toBe('/images/zundamon/smug_close.png')
    expect(getPetMotionFrameSequence('idle', 'normal', false)[0].src).toBe('/images/zundamon/mouth_close.png')
  })
})
