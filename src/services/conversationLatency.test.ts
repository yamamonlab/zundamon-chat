import { describe, expect, it } from 'vitest'
import {
  createConversationLatency,
  getSpokenResponseText,
  type LatencyMetric,
} from './conversationLatency'

const EMPTY_SNAPSHOT = {
  asrMs: null,
  firstContentMs: null,
  firstSentenceMs: null,
  firstAudioMs: null,
  playbackMs: null,
} as const

describe('createConversationLatency', () => {
  it('measures each metric from the injected speech-end clock', () => {
    let now = 1_000
    const tracker = createConversationLatency(() => now)

    expect(tracker.snapshot()).toEqual(EMPTY_SNAPSHOT)

    now = 1_125
    expect(tracker.mark('asrMs')).toBe(true)
    now = 1_240
    expect(tracker.mark('firstContentMs')).toBe(true)
    now = 1_315
    expect(tracker.mark('firstSentenceMs')).toBe(true)
    now = 1_460
    expect(tracker.mark('firstAudioMs')).toBe(true)
    now = 1_700
    expect(tracker.mark('playbackMs')).toBe(true)

    expect(tracker.snapshot()).toEqual({
      asrMs: 125,
      firstContentMs: 240,
      firstSentenceMs: 315,
      firstAudioMs: 460,
      playbackMs: 700,
    })
  })

  it('records only the first mark for each metric', () => {
    let now = 5_000
    const tracker = createConversationLatency(() => now)

    now = 5_100
    expect(tracker.mark('firstAudioMs')).toBe(true)
    now = 5_900
    expect(tracker.mark('firstAudioMs')).toBe(false)

    expect(tracker.snapshot().firstAudioMs).toBe(100)
  })

  it('ignores marks after cancellation', () => {
    let now = 8_000
    const tracker = createConversationLatency(() => now)

    now = 8_200
    expect(tracker.mark('asrMs')).toBe(true)
    tracker.cancel()
    now = 8_800

    expect(tracker.mark('firstContentMs')).toBe(false)
    expect(tracker.snapshot()).toEqual({ ...EMPTY_SNAPSHOT, asrMs: 200 })
  })

  it('accepts every supported latency metric', () => {
    const tracker = createConversationLatency(() => 10_000)
    const metrics: LatencyMetric[] = [
      'asrMs',
      'firstContentMs',
      'firstSentenceMs',
      'firstAudioMs',
      'playbackMs',
    ]

    for (const metric of metrics) {
      expect(tracker.mark(metric)).toBe(true)
    }
  })
})

describe('getSpokenResponseText', () => {
  it('removes a complete emotion tag before checking for content', () => {
    expect(getSpokenResponseText('[emotion:happy] こんにちはなのだ。')).toBe('こんにちはなのだ。')
    expect(getSpokenResponseText('[emotion:happy]')).toBe('')
  })

  it('does not count a partial emotion tag as response content', () => {
    expect(getSpokenResponseText('[')).toBe('')
    expect(getSpokenResponseText('[emo')).toBe('')
    expect(getSpokenResponseText('[emotion:happy')).toBe('')
    expect(getSpokenResponseText('[emotion:')).toBe('')
  })

  it('trims whitespace-only response content', () => {
    expect(getSpokenResponseText('  \n\t  ')).toBe('')
    expect(getSpokenResponseText('  返答なのだ。  ')).toBe('返答なのだ。')
  })
})
