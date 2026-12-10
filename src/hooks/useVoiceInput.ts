import { useState, useRef, useCallback } from "react"
import { VoiceRecorder, transcribeWithWhisper, checkWhisperHealth, type WhisperHealth } from "../services/speechRecognition"

export function useVoiceInput() {
  const [isListening, setIsListening] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const recorderRef = useRef(new VoiceRecorder())

  const startListening = useCallback(async (): Promise<boolean> => {
    if (recorderRef.current.isActive()) return true

    try {
      await recorderRef.current.start()
      setIsListening(true)
      return true
    } catch (err: unknown) {
      console.error("Mic start failed:", err)
      return false
    }
  }, [])

  const stopListeningAndTranscribe = useCallback(async (): Promise<string> => {
    const blob = await recorderRef.current.stop()
    setIsListening(false)

    if (blob === null) return ""

    setIsTranscribing(true)
    try {
      const text = await transcribeWithWhisper(blob)
      return text
    } catch (err: unknown) {
      console.error("Transcription failed:", err)
      return ""
    } finally {
      setIsTranscribing(false)
    }
  }, [])

  const checkHealth = useCallback(async (): Promise<WhisperHealth> => {
    return checkWhisperHealth()
  }, [])

  return {
    isListening,
    isTranscribing,
    startListening,
    stopListeningAndTranscribe,
    checkHealth,
  } as const
}
