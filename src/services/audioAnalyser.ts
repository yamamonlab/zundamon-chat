export class AudioAnalyser {
  private audioContext: AudioContext | null = null
  private analyserNode: AnalyserNode | null = null
  private sourceNode: MediaElementAudioSourceNode | null = null
  private dataArray: Uint8Array | null = null
  private animFrameId: number | null = null
  private onAmplitudeUpdate: ((amplitude: number) => void) | null = null
  private lastAudioElement: WeakRef<HTMLAudioElement> | null = null

  connect(audioElement: HTMLAudioElement, callback: (amplitude: number) => void): void {
    // 同じAudio要素への再接続はエラーになるのでガード
    if (this.lastAudioElement?.deref() === audioElement) {
      this.onAmplitudeUpdate = callback
      return
    }

    this.disconnect()

    this.audioContext = new AudioContext()
    this.analyserNode = this.audioContext.createAnalyser()
    this.analyserNode.fftSize = 256
    this.analyserNode.smoothingTimeConstant = 0.3

    this.sourceNode = this.audioContext.createMediaElementSource(audioElement)
    this.sourceNode.connect(this.analyserNode)
    this.analyserNode.connect(this.audioContext.destination)

    this.dataArray = new Uint8Array(this.analyserNode.frequencyBinCount)
    this.onAmplitudeUpdate = callback
    this.lastAudioElement = new WeakRef(audioElement)

    this.startLoop()
  }

  disconnect(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId)
      this.animFrameId = null
    }
    this.sourceNode?.disconnect()
    this.analyserNode?.disconnect()
    this.audioContext?.close()
    this.audioContext = null
    this.analyserNode = null
    this.sourceNode = null
    this.dataArray = null
    this.onAmplitudeUpdate = null
    this.lastAudioElement = null
  }

  private startLoop(): void {
    const loop = (): void => {
      if (!this.analyserNode || !this.dataArray || !this.onAmplitudeUpdate) return

      this.analyserNode.getByteFrequencyData(this.dataArray as unknown as Uint8Array<ArrayBuffer>)

      // 音声の振幅を0〜1で計算
      let sum = 0
      for (let i = 0; i < this.dataArray.length; i++) {
        sum += this.dataArray[i]
      }
      const amplitude = sum / (this.dataArray.length * 255)

      this.onAmplitudeUpdate(amplitude)
      this.animFrameId = requestAnimationFrame(loop)
    }

    this.animFrameId = requestAnimationFrame(loop)
  }
}
