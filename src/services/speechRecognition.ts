import { WHISPER_CONFIG, resolveServiceBase } from './serviceEndpoints'

export interface WhisperHealth {
  connected: boolean
  backend: string
  resolvedBackend: string
  model: string
}

export class VoiceRecorder {
  private mediaRecorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private stream: MediaStream | null = null

  async start(): Promise<void> {
    this.stop()
    this.chunks = []

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate: 16000,
        echoCancellation: true,
        noiseSuppression: true,
      },
    })

    const mimeType = this.findSupportedMimeType()

    this.mediaRecorder = new MediaRecorder(this.stream, {
      mimeType,
      audioBitsPerSecond: 64000,
    })

    this.mediaRecorder.ondataavailable = (e: BlobEvent): void => {
      if (e.data.size > 0) {
        this.chunks.push(e.data)
      }
    }

    this.mediaRecorder.start(1000)
  }

  async stop(): Promise<Blob | null> {
    if (this.mediaRecorder === null || this.mediaRecorder.state === "inactive") {
      this.stream?.getTracks().forEach((t) => t.stop())
      this.stream = null
      this.mediaRecorder = null
      return null
    }

    const recorder = this.mediaRecorder
    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        const mimeType = this.chunks[0]?.type || "audio/webm"
        const nextBlob = new Blob(this.chunks, { type: mimeType })
        this.chunks = []
        resolve(nextBlob)
      }
      recorder.stop()
    })

    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.mediaRecorder = null
    return blob
  }

  isActive(): boolean {
    return this.mediaRecorder?.state === "recording"
  }

  private findSupportedMimeType(): string {
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
      "audio/mp4",
    ]
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) return mime
    }
    return ""
  }
}

export async function transcribeWithWhisper(blob: Blob, signal?: AbortSignal): Promise<string> {
  const ext = blob.type.includes("webm") ? "webm"
    : blob.type.includes("ogg") ? "ogg"
    : blob.type.includes("mp4") ? "m4a"
    : "wav"

  const formData = new FormData()
  formData.append("audio", blob, "recording." + ext)

  const res = await fetch(`${resolveServiceBase(WHISPER_CONFIG.service)}${WHISPER_CONFIG.transcribePath}`, {
    method: "POST",
    body: formData,
    signal,
  })

  if (res.ok === false) {
    throw new Error("Whisper error: " + res.status)
  }

  const data = await res.json() as { text: string }
  const text = data.text?.trim() ?? ""

  if (HALLUCINATION_PATTERNS.some((p) => p.test(text))) {
    if (import.meta.env.DEV) {
      console.debug(`[Whisper] Hallucination detected, discarding: "${text}"`)
    }
    return ""
  }

  return text
}

const HALLUCINATION_PATTERNS = [
  /ご視聴ありがとうございました/,
  /ありがとうございました/,
  /お聴きいただきありがとうございました/,
  /ご清聴ありがとうございました/,
  / subtitles? by/i,
  /thank you for watching/i,
]

export async function checkWhisperHealth(): Promise<WhisperHealth> {
  try {
    const res = await fetch(`${resolveServiceBase(WHISPER_CONFIG.service)}${WHISPER_CONFIG.healthPath}`, {
      signal: AbortSignal.timeout(3000),
    })
    if (res.ok === false) {
      return {
        connected: false,
        backend: "unknown",
        resolvedBackend: "unknown",
        model: "",
      }
    }
    const data = await res.json() as {
      backend?: string
      resolved_backend?: string
      model?: string
    }
    return {
      connected: true,
      backend: data.backend ?? "unknown",
      resolvedBackend: data.resolved_backend ?? data.backend ?? "unknown",
      model: data.model ?? "",
    }
  } catch {
    return {
      connected: false,
      backend: "unknown",
      resolvedBackend: "unknown",
      model: "",
    }
  }
}
