import { afterEach, describe, expect, it, vi } from 'vitest'
import { AudioPlaybackQueue } from './audioQueue'

type AudioListener = () => void

class FakeAudio {
  static instances: FakeAudio[] = []
  static playBehavior: (audio: FakeAudio) => Promise<void> = async () => undefined
  readonly play = vi.fn(() => FakeAudio.playBehavior(this))
  readonly pause = vi.fn()
  src = ''
  private listeners = new Map<string, Set<AudioListener>>()

  constructor() {
    FakeAudio.instances.push(this)
  }

  addEventListener(event: string, listener: AudioListener): void {
    const listeners = this.listeners.get(event) ?? new Set<AudioListener>()
    listeners.add(listener)
    this.listeners.set(event, listeners)
  }

  emit(event: string): void {
    for (const listener of this.listeners.get(event) ?? []) {
      listener()
    }
  }
}

function createAnalyser(amplitudeData: number[] = [0, 64, 128, 255]): AnalyserNode {
  return {
    fftSize: 256,
    smoothingTimeConstant: 0.3,
    frequencyBinCount: 4,
    connect: vi.fn(),
    disconnect: vi.fn(),
    getByteFrequencyData: vi.fn((target: Uint8Array) => {
      target.set(amplitudeData)
    }),
  } as unknown as AnalyserNode
}

function installAudioGlobals(options: { failAudioContext?: boolean } = {}): {
  createObjectUrl: ReturnType<typeof vi.fn>
  revokeObjectUrl: ReturnType<typeof vi.fn>
  animationCallbacks: FrameRequestCallback[]
  cancelAnimationFrame: ReturnType<typeof vi.fn>
} {
  const createObjectUrl = vi.fn(() => `blob:${createObjectUrl.mock.calls.length}`)
  const revokeObjectUrl = vi.fn()
  const animationCallbacks: FrameRequestCallback[] = []
  const cancelAnimationFrame = vi.fn()
  vi.stubGlobal('URL', {
    createObjectURL: createObjectUrl,
    revokeObjectURL: revokeObjectUrl,
  } as unknown as typeof URL)
  vi.stubGlobal('Audio', FakeAudio as unknown as typeof Audio)
  vi.stubGlobal('AudioContext', class FakeAudioContext {
    readonly destination = {}
    readonly createAnalyser = vi.fn(() => createAnalyser())
    readonly createMediaElementSource = vi.fn(() => ({ connect: vi.fn(), disconnect: vi.fn() }))
    readonly close = vi.fn(() => Promise.resolve())
  } as unknown as typeof AudioContext)
  if (options.failAudioContext) {
    vi.stubGlobal('AudioContext', class FailingAudioContext {
      constructor() {
        throw new Error('AudioContext unavailable')
      }
    } as unknown as typeof AudioContext)
  }
  vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
    animationCallbacks.push(callback)
    return animationCallbacks.length
  }))
  vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame)

  return { createObjectUrl, revokeObjectUrl, animationCallbacks, cancelAnimationFrame }
}

afterEach(() => {
  FakeAudio.instances = []
  FakeAudio.playBehavior = async () => undefined
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('AudioPlaybackQueue', () => {
  it('emits playbackStart only after audio.play resolves', async () => {
    installAudioGlobals()
    const order: string[] = []
    FakeAudio.playBehavior = async () => {
      order.push('play')
    }
    const queue = new AudioPlaybackQueue()
    queue.on('playbackStart', () => order.push('playbackStart'))

    queue.enqueue(new ArrayBuffer(1))
    await Promise.resolve()

    expect(order).toEqual(['play', 'playbackStart'])
  })

  it('clears a rejected playback and revokes its blob URL', async () => {
    const { revokeObjectUrl } = installAudioGlobals()
    FakeAudio.playBehavior = async () => {
      throw new Error('autoplay blocked')
    }
    const queueEmpty = vi.fn()
    const queue = new AudioPlaybackQueue()
    queue.on('queueEmpty', queueEmpty)

    queue.enqueue(new ArrayBuffer(1))
    await Promise.resolve()
    await Promise.resolve()

    expect(queue.isPlaying).toBe(false)
    expect(queue.hasPending).toBe(false)
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:1')
    expect(queueEmpty).toHaveBeenCalledTimes(1)
  })

  it('revokes the active blob URL when stopped before playback resolves', () => {
    const { revokeObjectUrl } = installAudioGlobals()
    const playback = { resolve: (): void => undefined }
    FakeAudio.playBehavior = () => new Promise<void>((resolve) => {
      playback.resolve = resolve
    })
    const queue = new AudioPlaybackQueue()

    queue.enqueue(new ArrayBuffer(1))
    queue.stop()

    const audio = FakeAudio.instances[0]
    expect(audio.pause).toHaveBeenCalledTimes(1)
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:1')
    expect(queue.hasPending).toBe(false)
    playback.resolve()
  })

  it('drains queued segments in FIFO order and emits completion events', async () => {
    installAudioGlobals()
    const playResolvers: Array<() => void> = []
    const playedSources: string[] = []
    FakeAudio.playBehavior = (audio) => {
      playedSources.push(audio.src)
      return new Promise<void>((resolve) => {
        playResolvers.push(resolve)
      })
    }
    const playbackStart = vi.fn()
    const playbackEnd = vi.fn()
    const queueEmpty = vi.fn()
    const queue = new AudioPlaybackQueue()
    queue.on('playbackStart', playbackStart)
    queue.on('playbackEnd', playbackEnd)
    queue.on('queueEmpty', queueEmpty)

    queue.enqueue(new ArrayBuffer(1))
    await Promise.resolve()
    queue.enqueue(new ArrayBuffer(2))
    expect(FakeAudio.instances).toHaveLength(1)

    playResolvers[0]?.()
    await Promise.resolve()
    expect(queue.isPlaying).toBe(true)
    FakeAudio.instances[0]?.emit('ended')
    await Promise.resolve()
    expect(FakeAudio.instances).toHaveLength(2)
    expect(playedSources).toEqual(['blob:1', 'blob:2'])

    playResolvers[1]?.()
    await Promise.resolve()
    FakeAudio.instances[1]?.emit('ended')
    await Promise.resolve()

    expect(playbackStart).toHaveBeenCalledTimes(2)
    expect(playbackEnd).toHaveBeenCalledTimes(2)
    expect(queueEmpty).toHaveBeenCalledTimes(1)
    expect(queue.hasPending).toBe(false)
  })

  it('reports analyser amplitude and cancels its animation frame on stop', async () => {
    const { animationCallbacks, cancelAnimationFrame } = installAudioGlobals()
    const amplitude = vi.fn()
    const queue = new AudioPlaybackQueue()
    queue.on('amplitude', amplitude)
    queue.enqueue(new ArrayBuffer(1))
    await Promise.resolve()
    await Promise.resolve()

    animationCallbacks[0]?.(0)
    expect(amplitude).toHaveBeenCalledWith(0.43823529411764706)
    expect(queue.amplitude).toBe(0.43823529411764706)

    queue.stop()
    expect(cancelAnimationFrame).toHaveBeenCalledWith(2)
    expect(queue.amplitude).toBe(0)
    animationCallbacks[0]?.(0)
    expect(amplitude).toHaveBeenCalledTimes(1)
  })

  it('supports registering and removing every event listener type', () => {
    installAudioGlobals()
    const callback = vi.fn()
    const amplitudeCallback = vi.fn()
    const queue = new AudioPlaybackQueue()

    queue.on('playbackStart', callback)
    queue.on('playbackEnd', callback)
    queue.on('queueEmpty', callback)
    queue.on('amplitude', amplitudeCallback)
    queue.off('playbackStart', callback)
    queue.off('playbackEnd', callback)
    queue.off('queueEmpty', callback)
    queue.off('amplitude', amplitudeCallback)
    queue.off('unknown', callback)

    expect(callback).not.toHaveBeenCalled()
    expect(amplitudeCallback).not.toHaveBeenCalled()
  })

  it('ignores ended events from an old audio element after stop', async () => {
    installAudioGlobals()
    const playbackEnd = vi.fn()
    const queue = new AudioPlaybackQueue()
    queue.on('playbackEnd', playbackEnd)
    queue.enqueue(new ArrayBuffer(1))
    await Promise.resolve()
    const oldAudio = FakeAudio.instances[0]

    queue.stop()
    oldAudio?.emit('ended')
    oldAudio?.emit('error')

    expect(playbackEnd).not.toHaveBeenCalled()
    expect(queue.hasPending).toBe(false)
  })

  it('clears an active playback when the audio element reports an error', async () => {
    const { revokeObjectUrl, cancelAnimationFrame } = installAudioGlobals()
    const queueEmpty = vi.fn()
    const queue = new AudioPlaybackQueue()
    queue.on('queueEmpty', queueEmpty)
    queue.enqueue(new ArrayBuffer(1))
    await Promise.resolve()
    await Promise.resolve()

    FakeAudio.instances[0]?.emit('error')
    await Promise.resolve()

    expect(queue.isPlaying).toBe(false)
    expect(queue.hasPending).toBe(false)
    expect(queueEmpty).toHaveBeenCalledTimes(1)
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:1')
    expect(cancelAnimationFrame).toHaveBeenCalled()
  })

  it('recovers after a playback rejection and can play a later segment', async () => {
    const { revokeObjectUrl } = installAudioGlobals()
    let attempts = 0
    FakeAudio.playBehavior = async () => {
      attempts += 1
      if (attempts === 1) throw new Error('autoplay blocked')
    }
    const queueEmpty = vi.fn()
    const queue = new AudioPlaybackQueue()
    queue.on('queueEmpty', queueEmpty)

    queue.enqueue(new ArrayBuffer(1))
    await Promise.resolve()
    await Promise.resolve()
    queue.enqueue(new ArrayBuffer(2))
    await Promise.resolve()

    expect(attempts).toBe(2)
    expect(queueEmpty).toHaveBeenCalledTimes(1)
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:1')
    expect(queue.isPlaying).toBe(true)
  })

  it('cleans up when AudioContext setup fails', async () => {
    const { revokeObjectUrl } = installAudioGlobals({ failAudioContext: true })
    const queueEmpty = vi.fn()
    const queue = new AudioPlaybackQueue()
    queue.on('queueEmpty', queueEmpty)

    queue.enqueue(new ArrayBuffer(1))
    await Promise.resolve()

    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:1')
    expect(queueEmpty).toHaveBeenCalledTimes(1)
    expect(queue.hasPending).toBe(false)
  })
})
