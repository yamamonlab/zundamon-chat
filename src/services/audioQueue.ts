/**
 * 音声逐次再生キュー
 * VOICEVOXで生成された音声セグメントを順番に再生する
 * audioAnalyser.ts と同じ AnalyserNode パターンで振幅監視を行う
 */

type EventName = 'playbackStart' | 'playbackEnd' | 'queueEmpty' | 'amplitude'

type EventCallback = (() => void) | ((amplitude: number) => void)

export class AudioPlaybackQueue {
  private queue: ArrayBuffer[] = []
  private currentAudio: HTMLAudioElement | null = null
  private currentBlobUrl: string | null = null
  private audioContext: AudioContext | null = null
  private analyserNode: AnalyserNode | null = null
  private sourceNode: MediaElementAudioSourceNode | null = null
  private dataArray: Uint8Array | null = null
  private isPlayingFlag = false
  private stopped = false
  private animFrameId: number | null = null
  private currentAmplitude = 0

  // イベントコールバック
  private playbackStartCallbacks: Set<() => void> = new Set()
  private playbackEndCallbacks: Set<() => void> = new Set()
  private queueEmptyCallbacks: Set<() => void> = new Set()
  private amplitudeCallbacks: Set<(amplitude: number) => void> = new Set()

  /** 音声データをキューに追加。再生中でなければ即座に再生開始 */
  enqueue(audioData: ArrayBuffer): void {
    if (this.stopped) return
    const shouldStart = !this.hasPending
    this.queue.push(audioData)

    if (shouldStart) {
      void this.playNext()
    }
  }

  /** 現在の再生を停止し、キューをクリアしてリソースを解放 */
  stop(): void {
    this.stopped = true
    this.isPlayingFlag = false

    // アニメーションループの停止
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId)
      this.animFrameId = null
    }

    // 現在再生中のAudioを停止
    if (this.currentAudio) {
      this.currentAudio.pause()
      this.currentAudio.src = ''
      this.currentAudio = null
    }

    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl)
      this.currentBlobUrl = null
    }

    // ソースノードの切断
    this.sourceNode?.disconnect()
    this.sourceNode = null

    // AudioContextを閉じる
    this.analyserNode?.disconnect()
    this.audioContext?.close()
    this.audioContext = null
    this.analyserNode = null
    this.dataArray = null

    // キューをクリア
    this.queue = []
    this.currentAmplitude = 0
  }

  /** 再生中かどうか */
  get isPlaying(): boolean {
    return this.isPlayingFlag
  }

  /** 再生開始前のplay()待ちも完了判定に含める */
  get hasPending(): boolean {
    return this.isPlayingFlag || this.currentAudio !== null || this.queue.length > 0
  }

  /** 現在の振幅値（0〜1） */
  get amplitude(): number {
    return this.currentAmplitude
  }

  /** イベントリスナーの登録 */
  on(event: EventName, callback: EventCallback): void {
    switch (event) {
      case 'playbackStart':
        this.playbackStartCallbacks.add(callback as () => void)
        break
      case 'playbackEnd':
        this.playbackEndCallbacks.add(callback as () => void)
        break
      case 'queueEmpty':
        this.queueEmptyCallbacks.add(callback as () => void)
        break
      case 'amplitude':
        this.amplitudeCallbacks.add(callback as (amplitude: number) => void)
        break
    }
  }

  /** イベントリスナーの解除 */
  off(event: string, callback: EventCallback): void {
    switch (event) {
      case 'playbackStart':
        this.playbackStartCallbacks.delete(callback as () => void)
        break
      case 'playbackEnd':
        this.playbackEndCallbacks.delete(callback as () => void)
        break
      case 'queueEmpty':
        this.queueEmptyCallbacks.delete(callback as () => void)
        break
      case 'amplitude':
        this.amplitudeCallbacks.delete(callback as (amplitude: number) => void)
        break
    }
  }

  /** キューから次のセグメントを取り出して再生 */
  private async playNext(): Promise<void> {
    // 停止フラグ or キュー空なら終了
    if (this.stopped) return
    if (this.queue.length === 0) {
      this.isPlayingFlag = false
      this.stopAmplitudeLoop()
      this.emitCallbacks(this.queueEmptyCallbacks)
      return
    }

    const audioData = this.queue.shift() as ArrayBuffer

    // Blob URLの生成
    const blob = new Blob([audioData], { type: 'audio/wav' })
    const blobUrl = URL.createObjectURL(blob)

    // Audio要素の作成
    const audio = new Audio()
    audio.src = blobUrl
    this.currentAudio = audio
    this.currentBlobUrl = blobUrl

    try {
      // AudioContextとAnalyserNodeの初期化（初回のみ）
      if (!this.audioContext) {
        this.audioContext = new AudioContext()
        this.analyserNode = this.audioContext.createAnalyser()
        // audioAnalyser.ts と同じ設定値
        this.analyserNode.fftSize = 256
        this.analyserNode.smoothingTimeConstant = 0.3
        this.dataArray = new Uint8Array(this.analyserNode.frequencyBinCount)

        // AnalyserNode → 出力（destination）に接続
        this.analyserNode.connect(this.audioContext.destination)
      }

      // 古いソースノードを切断（Audio要素ごとに作り直す必要がある）
      this.sourceNode?.disconnect()
      this.sourceNode = this.audioContext.createMediaElementSource(audio)
      if (this.analyserNode) {
        this.sourceNode.connect(this.analyserNode)
      } else {
        this.sourceNode.connect(this.audioContext.destination)
      }

      // 再生完了時の処理
      audio.addEventListener('ended', () => {
        if (this.currentAudio !== audio) return
        this.releaseAudio(audio, blobUrl)
        this.isPlayingFlag = false
        this.emitCallbacks(this.playbackEndCallbacks)
        void this.playNext()
      })
      audio.addEventListener('error', () => {
        this.handlePlaybackFailure(audio, blobUrl)
      })

      // 実際に再生が開始できた後で状態とイベントを更新する
      await audio.play()
      if (this.stopped || this.currentAudio !== audio) return

      this.isPlayingFlag = true
      this.emitCallbacks(this.playbackStartCallbacks)

      // 振幅監視ループを開始
      this.startAmplitudeLoop()
    } catch {
      this.handlePlaybackFailure(audio, blobUrl)
    }
  }

  private handlePlaybackFailure(audio: HTMLAudioElement, blobUrl: string): void {
    if (this.currentAudio !== audio) return

    this.releaseAudio(audio, blobUrl)
    this.isPlayingFlag = false
    this.stopAmplitudeLoop()
    this.sourceNode?.disconnect()
    this.sourceNode = null
    this.analyserNode?.disconnect()
    this.audioContext?.close()
    this.audioContext = null
    this.analyserNode = null
    this.dataArray = null
    this.queue = []
    if (!this.stopped) {
      this.emitCallbacks(this.queueEmptyCallbacks)
    }
  }

  /** 再生拒否・停止時もAudio要素とBlob URLを同じ経路で解放する */
  private releaseAudio(audio: HTMLAudioElement, blobUrl: string): void {
    if (this.currentAudio === audio) {
      audio.pause()
      audio.src = ''
      this.currentAudio = null
    }
    if (this.currentBlobUrl === blobUrl) {
      this.currentBlobUrl = null
    }
    URL.revokeObjectURL(blobUrl)
  }

  /** 振幅監視ループの開始 */
  private startAmplitudeLoop(): void {
    this.stopAmplitudeLoop()

    const loop = (): void => {
      if (!this.analyserNode || !this.dataArray) return

      // audioAnalyser.ts と同じパターンで周波数データを取得
      this.analyserNode.getByteFrequencyData(this.dataArray as unknown as Uint8Array<ArrayBuffer>)

      // 音声の振幅を0〜1で計算（audioAnalyser.ts と同じ計算式）
      let sum = 0
      for (let i = 0; i < this.dataArray.length; i++) {
        sum += this.dataArray[i] as number
      }
      this.currentAmplitude = sum / (this.dataArray.length * 255)

      // コールバックに現在の振幅を通知
      for (const cb of this.amplitudeCallbacks) {
        cb(this.currentAmplitude)
      }

      this.animFrameId = requestAnimationFrame(loop)
    }

    this.animFrameId = requestAnimationFrame(loop)
  }

  /** 振幅監視ループの停止 */
  private stopAmplitudeLoop(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId)
      this.animFrameId = null
    }
  }

  /** コールバックセットを一括実行 */
  private emitCallbacks(callbacks: Set<() => void>): void {
    for (const cb of callbacks) {
      cb()
    }
  }
}
