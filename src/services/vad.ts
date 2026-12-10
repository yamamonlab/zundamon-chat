// Voice Activity Detection (VAD) サービス
// マイク入力を監視し、ユーザーの発声開始・終了を検出する

/** VADの設定パラメータ */
export interface VADConfig {
  /** 発声中と判定するRMSエネルギー閾値 (デフォルト: 0.01) */
  energyThreshold: number
  /** 発声開始と判定するまでの連続フレーム時間 (ms, デフォルト: 200) */
  speechStartMs: number
  /** 発声終了と判定するまでの連続フレーム時間 (ms, デフォルト: 800) */
  speechEndMs: number
  /** resume後の猶予期間 (ms, デフォルト: 500) */
  gracePeriodMs: number
}

/** VADの内部状態 */
type VADState = 'idle' | 'speech' | 'silence'

/** イベントの種類 */
type VADEvent = 'speechStart' | 'speechEnd' | 'energy'

/** デフォルト設定 */
const DEFAULT_CONFIG: VADConfig = {
  energyThreshold: 0.015,
  speechStartMs: 200,
  speechEndMs: 600,
  gracePeriodMs: 500,
}

/** requestAnimationFrame のフレーム間隔 (ms) — 60fps前提 */
const FRAME_INTERVAL_MS = 16

export class VoiceActivityDetector {
  private config: VADConfig
  private audioContext: AudioContext | null = null
  private analyserNode: AnalyserNode | null = null
  private sourceNode: MediaStreamAudioSourceNode | null = null
  private dataArray: Uint8Array | null = null
  private animFrameId: number | null = null

  // バックグラウンドタブ対応
  private useInterval = false
  private intervalId: ReturnType<typeof setInterval> | null = null
  private visibilityHandler: (() => void) | null = null

  // 状態管理
  private state: VADState = 'idle'
  private consecutiveFrames = 0
  private paused = false
  private inGracePeriod = false
  private graceTimerId: ReturnType<typeof setTimeout> | null = null

  // イベントリスナー
  private listeners: Map<'speechStart' | 'speechEnd', Set<() => void>> = new Map()
  private energyListeners: Set<(energy: number) => void> = new Set()

  constructor(
    private stream: MediaStream,
    config?: Partial<VADConfig>
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.initAudio()
  }

  /** AudioContext, AnalyserNode, MediaStreamSource の初期化 */
  private initAudio(): void {
    this.audioContext = new AudioContext()
    this.analyserNode = this.audioContext.createAnalyser()
    this.analyserNode.fftSize = 2048
    this.analyserNode.smoothingTimeConstant = 0.3

    this.sourceNode = this.audioContext.createMediaStreamSource(this.stream)
    this.sourceNode.connect(this.analyserNode)

    // 時間領域データ用バッファ
    this.dataArray = new Uint8Array(this.analyserNode.frequencyBinCount)
  }

  /** 内部のAudioContext参照を取得する（バックグラウンド復帰時のresume用） */
  get audioContextRef(): AudioContext | null {
    return this.audioContext
  }

  /** 監視ループを開始する */
  async start(): Promise<void> {
    if (this.animFrameId !== null) return

    this.state = 'idle'
    this.consecutiveFrames = 0

    await this.audioContext?.resume()
    this.startLoop()
  }

  /** イベントの発火を一時停止する。AudioContextとストリームは維持 */
  pause(): void {
    this.paused = true
    this.cancelGraceTimer()
    this.inGracePeriod = false
  }

  /** イベントの発火を再開する。猶予期間を指定可能 */
  resume(afterGracePeriodMs?: number): void {
    this.paused = false
    this.state = 'idle'
    this.consecutiveFrames = 0

    // 猶予期間の設定
    const graceMs = afterGracePeriodMs ?? this.config.gracePeriodMs
    if (graceMs > 0) {
      this.inGracePeriod = true
      this.graceTimerId = setTimeout(() => {
        this.inGracePeriod = false
        this.graceTimerId = null
      }, graceMs)
    }
  }

  /** 監視を停止し、リソースを解放する。MediaStreamは停止しない（呼び出し元の責任） */
  stop(): void {
    // visibilitychange リスナーを解除
    if (this.visibilityHandler !== null) {
      document.removeEventListener('visibilitychange', this.visibilityHandler)
      this.visibilityHandler = null
    }

    // setInterval ループを停止
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    this.useInterval = false

    // rAF ループを停止
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId)
      this.animFrameId = null
    }

    this.cancelGraceTimer()

    this.sourceNode?.disconnect()
    this.analyserNode?.disconnect()
    this.audioContext?.close()

    this.audioContext = null
    this.analyserNode = null
    this.sourceNode = null
    this.dataArray = null
    this.state = 'idle'
    this.consecutiveFrames = 0
    this.paused = false
    this.inGracePeriod = false
    this.energyListeners.clear()
    this.listeners.clear()
  }

  /** イベントリスナーを登録する */
  on(event: 'speechStart' | 'speechEnd', callback: () => void): void
  on(event: 'energy', callback: (energy: number) => void): void
  on(event: VADEvent, callback: (() => void) | ((energy: number) => void)): void {
    if (event === 'energy') {
      this.energyListeners.add(callback as (energy: number) => void)
      return
    }
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(callback as () => void)
  }

  /** イベントリスナーを削除する */
  off(event: 'speechStart' | 'speechEnd', callback: () => void): void
  off(event: 'energy', callback: (energy: number) => void): void
  off(event: VADEvent, callback: (() => void) | ((energy: number) => void)): void {
    if (event === 'energy') {
      this.energyListeners.delete(callback as (energy: number) => void)
      return
    }
    this.listeners.get(event)?.delete(callback as () => void)
  }

  /** speechStart/speechEnd イベントを発火させる */
  private emit(event: 'speechStart' | 'speechEnd'): void {
    this.listeners.get(event)?.forEach((cb) => cb())
  }

  /** energy イベントを発火させる（一時停止中も毎フレーム通知） */
  private emitEnergy(energy: number): void {
    for (const cb of this.energyListeners) cb(energy)
  }

  /** 猶予期間タイマーをキャンセルする */
  private cancelGraceTimer(): void {
    if (this.graceTimerId !== null) {
      clearTimeout(this.graceTimerId)
      this.graceTimerId = null
    }
  }

  /** 監視ループの本体 — visibilitychangeに応じてrAF/setIntervalを切り替え */
  private startLoop(): void {
    const loop = (): void => {
      if (!this.analyserNode || !this.dataArray) return

      this.analyserNode.getByteTimeDomainData(
        this.dataArray as unknown as Uint8Array<ArrayBuffer>
      )

      const energy = this.calculateRMS(this.dataArray)

      // energy は一時停止中も毎フレーム通知（UIレベル表示用）
      this.emitEnergy(energy)

      if (!this.paused && !this.inGracePeriod) {
        this.processEnergy(energy)
      }

      // rAFモードの場合のみ次フレームを要求
      if (!this.useInterval) {
        this.animFrameId = requestAnimationFrame(loop)
      }
    }

    // 初期は rAF で駆動
    this.animFrameId = requestAnimationFrame(loop)

    // visibilitychange リスナー：バックグラウンドタブでもVADを継続
    this.visibilityHandler = (): void => {
      if (document.hidden) {
        // タブ非表示 → rAF停止、setInterval(50ms)にフォールバック
        if (this.animFrameId !== null) {
          cancelAnimationFrame(this.animFrameId)
          this.animFrameId = null
        }
        this.useInterval = true
        this.intervalId = setInterval(() => loop(), 50)

        if (import.meta.env.DEV) {
          console.debug('[VAD] Tab hidden — switched to setInterval (50ms)')
        }
      } else {
        // タブ表示復帰 → setInterval停止、rAFに復帰
        if (this.intervalId !== null) {
          clearInterval(this.intervalId)
          this.intervalId = null
        }
        this.useInterval = false
        this.animFrameId = requestAnimationFrame(loop)

        if (import.meta.env.DEV) {
          console.debug('[VAD] Tab visible — switched to requestAnimationFrame')
        }
      }
    }

    document.addEventListener('visibilitychange', this.visibilityHandler)
  }

  /** RMSエネルギーを計算する (0〜1の範囲に正規化) */
  private calculateRMS(data: Uint8Array): number {
    let sumOfSquares = 0

    for (let i = 0; i < data.length; i++) {
      // 0-255のサンプルを-1〜+1に正規化して二乗和を計算
      const normalized = (data[i] - 128) / 128
      sumOfSquares += normalized * normalized
    }

    return Math.sqrt(sumOfSquares / data.length)
  }

  /**
   * エネルギー値に基づいて状態遷移を判定する
   * - 閾値以上が連続で speechStartMs 続けば → speechStart 発火
   * - 閾値未満が連続で speechEndMs 続けば → speechEnd 発火
   */
  private processEnergy(energy: number): void {
    const isAboveThreshold = energy >= this.config.energyThreshold

    if (isAboveThreshold) {
      // 発声中のフレーム
      if (this.state === 'speech') {
        // すでに発声中ならカウンターをリセット
        this.consecutiveFrames = 0
      } else {
        // idle/silence から閾値以上を検出
        this.consecutiveFrames++

        // 連続フレーム数が発声開始閾値を超えたら speechStart
        const requiredFrames = Math.ceil(
          this.config.speechStartMs / FRAME_INTERVAL_MS
        )
        if (this.consecutiveFrames >= requiredFrames) {
          this.state = 'speech'
          this.consecutiveFrames = 0
          this.emit('speechStart')
        }
      }
    } else {
      // 静寂フレーム
      if (this.state === 'speech') {
        // 発声中に静寂を検出
        this.consecutiveFrames++

        // 連続フレーム数が発声終了閾値を超えたら speechEnd
        const requiredFrames = Math.ceil(
          this.config.speechEndMs / FRAME_INTERVAL_MS
        )
        if (this.consecutiveFrames >= requiredFrames) {
          this.state = 'silence'
          this.consecutiveFrames = 0
          this.emit('speechEnd')
        }
      } else if (this.state === 'silence' || this.state === 'idle') {
        // すでに静寂状態ならカウンターをリセット
        this.consecutiveFrames = 0
      }
    }
  }
}
