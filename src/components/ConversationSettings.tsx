import type { LatencySnapshot } from '../services/conversationLatency'

interface Props {
  thinkingEnabled: boolean
  disabled: boolean
  onThinkingChange: (enabled: boolean) => void
  latency: LatencySnapshot | null
}

const milestones: readonly [keyof LatencySnapshot, string][] = [
  ['asrMs', '文字起こし完了'],
  ['firstContentMs', '最初の返答文字'],
  ['firstSentenceMs', '最初の一文'],
  ['firstAudioMs', '最初の音声合成完了'],
  ['playbackMs', '最初の音声再生開始'],
]

export function ConversationSettings({ thinkingEnabled, disabled, onThinkingChange, latency }: Props) {
  return <section aria-label="応答速度の設定">
    <label className="stage-model-select">応答モード
      <select value={thinkingEnabled ? 'deliberate' : 'conversation'} disabled={disabled}
        onChange={(event) => onThinkingChange(event.target.value === 'deliberate')}>
        <option value="conversation">会話（思考OFF・速さ優先）</option>
        <option value="deliberate">熟考（思考ON・時間がかかります）</option>
      </select>
    </label>
    <p className="stage-modal__note">文字・音声の両方に適用します。変更は会話を停止してから行ってください。思考モード対応モデルで利用できます。</p>
    <details className="stage-model-select">
      <summary>直近の音声会話の待ち時間</summary>
      <p>発話終了を検出してからの累積時間です。直前の無音待ち約0.6秒は含みません。各値は足し合わせないでください。</p>
      {latency ? <dl aria-label="音声会話の計測結果">
        {milestones.map(([key, label]) => <div key={key}>
          <dt>{label}</dt>
          <dd>{latency[key] === null ? '—（未到達）' : `${(latency[key] / 1000).toFixed(2)} 秒`}</dd>
        </div>)}
      </dl> : <p>音声会話を行うと計測結果が表示されます。</p>}
      <p>停止・失敗時は到達した項目だけ表示します。モード変更前の値も次の音声ターンまで残ります。文字入力は対象外です。</p>
    </details>
  </section>
}
