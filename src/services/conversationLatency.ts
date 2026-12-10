export interface LatencySnapshot {
  asrMs: number | null
  firstContentMs: number | null
  firstSentenceMs: number | null
  firstAudioMs: number | null
  playbackMs: number | null
}

export type LatencyMetric = keyof LatencySnapshot

export interface ConversationLatencyTracker {
  mark: (metric: LatencyMetric) => boolean
  snapshot: () => LatencySnapshot
  cancel: () => void
}

const EMPTY_SNAPSHOT: LatencySnapshot = {
  asrMs: null,
  firstContentMs: null,
  firstSentenceMs: null,
  firstAudioMs: null,
  playbackMs: null,
}

const defaultClock = (): number => {
  return performance.now()
}

export function createConversationLatency(now: () => number = defaultClock): ConversationLatencyTracker {
  const startedAt = now()
  let snapshot: LatencySnapshot = { ...EMPTY_SNAPSHOT }
  let cancelled = false

  return {
    mark(metric: LatencyMetric): boolean {
      if (cancelled || snapshot[metric] !== null) return false

      snapshot = {
        ...snapshot,
        [metric]: Math.max(0, now() - startedAt),
      }
      return true
    },

    snapshot(): LatencySnapshot {
      return { ...snapshot }
    },

    cancel(): void {
      cancelled = true
    },
  }
}

export function getSpokenResponseText(text: string): string {
  const trimmed = text.trimStart()
  const emotionPrefix = '[emotion:'
  if (trimmed.startsWith('[') && emotionPrefix.startsWith(trimmed.toLowerCase())) {
    return ''
  }
  if (trimmed.toLowerCase().startsWith(emotionPrefix)) {
    const closingBracket = trimmed.indexOf(']')
    if (closingBracket === -1) return ''
    return trimmed.slice(closingBracket + 1).trim()
  }

  return text.trim()
}
