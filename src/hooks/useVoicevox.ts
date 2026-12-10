import { useState, useRef, useCallback, useEffect } from 'react'
import { synthesizeVoice, checkVoicevoxHealth } from '../services/voicevox'
import { AudioAnalyser } from '../services/audioAnalyser'

export function useVoicevox() {
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isSynthesizing, setIsSynthesizing] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const analyserRef = useRef<AudioAnalyser>(new AudioAnalyser())
  const [amplitude, setAmplitude] = useState(0)
  const generationRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)
  const releasePlaybackRef = useRef<(() => void) | null>(null)
  const resolvePlaybackRef = useRef<(() => void) | null>(null)
  const rejectPlaybackRef = useRef<((error: Error) => void) | null>(null)

  const stop = useCallback((): void => {
    generationRef.current += 1
    abortControllerRef.current?.abort()
    abortControllerRef.current = null

    releasePlaybackRef.current?.()
    releasePlaybackRef.current = null
    resolvePlaybackRef.current?.()
    resolvePlaybackRef.current = null
    rejectPlaybackRef.current = null

    if (audioRef.current) {
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current.pause()
      audioRef.current.src = ''
      audioRef.current = null
    }
    analyserRef.current.disconnect()
    setIsSynthesizing(false)
    setIsSpeaking(false)
    setAmplitude(0)
  }, [])

  const speak = useCallback(async (text: string): Promise<void> => {
    // 既存の再生を停止
    stop()
    const generation = generationRef.current
    const abortController = new AbortController()
    abortControllerRef.current = abortController
    setIsSynthesizing(true)

    try {
      const wavData = await synthesizeVoice(text, undefined, abortController.signal)
      if (generationRef.current !== generation || abortController.signal.aborted) return

      const blob = new Blob([wavData], { type: 'audio/wav' })
      const url = URL.createObjectURL(blob)

      const audio = new Audio(url)
      audioRef.current = audio

      let released = false
      const release = (): void => {
        if (released) return
        released = true
        if (releasePlaybackRef.current === release) {
          releasePlaybackRef.current = null
        }
        URL.revokeObjectURL(url)
      }
      releasePlaybackRef.current = release

      const resetCurrentPlayback = (): void => {
        if (generationRef.current !== generation || audioRef.current !== audio) return
        audio.pause()
        audio.src = ''
        audioRef.current = null
        analyserRef.current.disconnect()
        setIsSpeaking(false)
        setAmplitude(0)
      }

      // AudioAnalyser に接続して口パク用振幅を取得
      analyserRef.current.connect(audio, (amp) => {
        setAmplitude(amp)
      })

      const playbackFinished = new Promise<void>((resolve, reject) => {
        resolvePlaybackRef.current = () => {
          resolvePlaybackRef.current = null
          rejectPlaybackRef.current = null
          resolve()
        }
        rejectPlaybackRef.current = (error: Error) => {
          resolvePlaybackRef.current = null
          rejectPlaybackRef.current = null
          reject(error)
        }
        audio.onended = () => {
          release()
          if (generationRef.current !== generation || audioRef.current !== audio) return
          resetCurrentPlayback()
          resolvePlaybackRef.current?.()
        }
        audio.onerror = () => {
          release()
          if (generationRef.current !== generation || audioRef.current !== audio) return
          resetCurrentPlayback()
          rejectPlaybackRef.current?.(new Error('Audio playback error'))
        }
      })
      void playbackFinished.catch(() => undefined)

      await audio.play()
      if (generationRef.current !== generation || abortController.signal.aborted || audioRef.current !== audio) {
        release()
        return
      }
      setIsSpeaking(true)
      setIsSynthesizing(false)
      await playbackFinished
    } catch (error: unknown) {
      if (generationRef.current !== generation || abortController.signal.aborted) return
      releasePlaybackRef.current?.()
      releasePlaybackRef.current = null
      resolvePlaybackRef.current = null
      rejectPlaybackRef.current = null
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
        audioRef.current = null
      }
      analyserRef.current.disconnect()
      setIsSpeaking(false)
      setAmplitude(0)
      throw error
    } finally {
      if (generationRef.current === generation) {
        abortControllerRef.current = null
        setIsSynthesizing(false)
      }
    }
  }, [stop])

  const checkHealth = useCallback(async (): Promise<boolean> => {
    return checkVoicevoxHealth()
  }, [])

  useEffect(() => {
    return (): void => {
      stop()
    }
  }, [stop])

  return { isSpeaking, isSynthesizing, amplitude, speak, stop, checkHealth } as const
}
