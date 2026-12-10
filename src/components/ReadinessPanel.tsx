import type { CommercialReadiness } from '../services/commercialReadiness'

export interface ReadinessNotice {
  tone: 'info' | 'warning' | 'danger'
  title: string
  message: string
}

interface ReadinessPanelProps {
  readiness: CommercialReadiness
  notice?: ReadinessNotice | null
  onStartRealtime: () => Promise<void>
  isTauri?: boolean
  isStartingWhisper?: boolean
  onStartWhisper?: () => Promise<void>
}

const levelLabel: Record<CommercialReadiness['level'], string> = {
  ready: 'READY',
  degraded: 'TEXT MODE',
  blocked: 'SETUP NEEDED',
}

const actionLabel: Record<CommercialReadiness['primaryAction'], string> = {
  'start-realtime': '音声会話を開始',
  'continue-text': 'テキストで続行',
  'fix-ollama': 'Ollamaを準備',
}

export function ReadinessPanel({
  readiness,
  notice,
  onStartRealtime,
  isTauri = false,
  isStartingWhisper = false,
  onStartWhisper,
}: ReadinessPanelProps) {
  const showIssues = readiness.issues.length > 0
  const primaryDisabled = readiness.primaryAction !== 'start-realtime'
  const showWhisperAction = readiness.issues.some((issue) => issue.service === 'whisper')

  return (
    <section
      className={`readiness-panel readiness-panel--${readiness.level}`}
      aria-labelledby="readiness-title"
    >
      <div className="readiness-panel__header">
        <div>
          <p className="readiness-panel__eyebrow">LOCAL STACK READINESS</p>
          <h2 id="readiness-title">起動準備</h2>
        </div>
        <span className="readiness-panel__badge">{levelLabel[readiness.level]}</span>
      </div>

      <p className="readiness-panel__summary">{readiness.summary}</p>

      {notice && (
        <div className={`readiness-panel__notice readiness-panel__notice--${notice.tone}`} role="status">
          <strong>{notice.title}</strong>
          <span>{notice.message}</span>
        </div>
      )}

      <div className="readiness-panel__capabilities" aria-label="利用可能な機能">
        <span className={readiness.canTextChat ? 'is-ok' : 'is-ng'}>Text chat</span>
        <span className={readiness.canVoiceChat ? 'is-ok' : 'is-ng'}>Voice input</span>
        <span className={readiness.canVoiceOutput ? 'is-ok' : 'is-ng'}>Voice output</span>
      </div>

      {showIssues && (
        <ul className="readiness-panel__issues">
          {readiness.issues.map((issue) => (
            <li key={issue.service} className={`readiness-panel__issue readiness-panel__issue--${issue.severity}`}>
              <strong>{issue.title}</strong>
              <span>{issue.impact}</span>
              <small>{issue.recovery}</small>
            </li>
          ))}
        </ul>
      )}

      <div className="readiness-panel__actions">
        <button
          type="button"
          className="readiness-panel__primary"
          onClick={onStartRealtime}
          disabled={primaryDisabled}
          aria-disabled={primaryDisabled}
        >
          {actionLabel[readiness.primaryAction]}
        </button>
        {showWhisperAction && (
          isTauri && onStartWhisper ? (
            <button
              type="button"
              className="readiness-panel__secondary"
              onClick={onStartWhisper}
              disabled={isStartingWhisper}
              aria-disabled={isStartingWhisper}
            >
              {isStartingWhisper ? 'Whisper起動中...' : 'Whisperを起動'}
            </button>
          ) : (
            <code className="readiness-panel__command">make whisper</code>
          )
        )}
        {readiness.primaryAction !== 'start-realtime' && (
          <span className="readiness-panel__hint">
            {readiness.canTextChat ? '設定を閉じ「文字で話す」から相談できます。' : 'Ollamaと使用するモデルの準備が必要です。'}
          </span>
        )}
      </div>
    </section>
  )
}
