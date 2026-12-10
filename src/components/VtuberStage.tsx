import { useRef, useState, type ReactNode, type FormEvent } from 'react'
import type { ChatMessage, Emotion } from '../types'
import type { PersonaVariant } from '../services/persona'
import { VtuberPortrait } from './VtuberPortrait'
import { MessageList } from './MessageList'
import './VtuberStage.css'

interface Props {
  persona?: PersonaVariant
  amplitude: number
  isSpeaking: boolean
  isThinking: boolean
  emotion: Emotion
  messages: ChatMessage[]
  /** Kept for callers during migration; response text is only shown in history. */
  subtitle?: string
  status: string
  active: boolean
  busy: boolean
  starting: boolean
  canText: boolean
  canVoice: boolean
  notice: string | null
  settings: ReactNode
  onSend: (text: string) => void
  onVoice: () => void
  onStop: () => void
}

function TextComposer({ disabled, onSend }: { disabled: boolean; onSend: Props['onSend'] }) {
  const [text, setText] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (disabled || !text.trim()) return
    onSend(text.trim())
    setText('')
  }
  return <form className="stage-composer" onSubmit={submit}>
    <textarea aria-label="ずんだもんへのメッセージ" placeholder="今日あったこと、聞いてほしいこと…"
      rows={2} value={text} disabled={disabled} maxLength={4000}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
      }} />
    <button type="submit" disabled={disabled || !text.trim()}>送信</button>
  </form>
}

export function VtuberStage(props: Props) {
  const persona = props.persona ?? 'normal'
  const settingsRef = useRef<HTMLDialogElement>(null)
  const historyRef = useRef<HTMLDialogElement>(null)
  const [textOpen, setTextOpen] = useState(false)
  const openSettings = () => settingsRef.current?.showModal()
  const onVoice = () => {
    if (!props.active && !props.canVoice) { openSettings(); return }
    props.onVoice()
  }
  return <div className="vtuber-app" data-persona={persona}>
    <header className="stage-header">
      <a className="stage-brand" href="#main-stage" aria-label="ずんだもんのステージへ">
        <span className="stage-brand__mark" aria-hidden="true">ず</span>
        <div><h1>ずんだもん</h1>
          <span className="stage-brand__edition">AI COMPANION · LOCAL STAGE</span></div>
      </a>
      <nav aria-label="会話メニュー">
        <button onClick={() => historyRef.current?.showModal()}>会話の履歴</button>
        <button onClick={openSettings}>設定</button>
      </nav>
    </header>

    <main id="main-stage" className="vtuber-stage">
      <div className="stage-intro"><span className="stage-intro__line" />
        ひと息ついて、話そう。
        <span className="stage-intro__line" /></div>
      <div className="stage-scene">
        <div className="stage-scene__halo" aria-hidden="true" />
        <div className="stage-status" role="status"><span data-active={props.active || props.isSpeaking} />{props.status}</div>
        <VtuberPortrait amplitude={props.amplitude} isSpeaking={props.isSpeaking}
          isThinking={props.isThinking} emotion={props.emotion} persona={persona} />
        <div className="stage-scene__baseline" aria-hidden="true" />
      </div>
      <div className="stage-controls">
        <button className="stage-primary" onClick={onVoice} disabled={props.starting || (!props.active && props.busy)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
          </svg>
          {props.starting ? 'マイクを準備中…' : props.active ? '会話を終了' : '音声で話す'}
        </button>
        {(props.busy || props.active || props.starting) && <button className="stage-stop" onClick={props.onStop}>応答を止める</button>}
        <button className="stage-text-toggle" aria-expanded={textOpen} aria-controls="stage-text-input"
          onClick={() => setTextOpen(!textOpen)}>{textOpen ? '文字入力を閉じる' : '文字で話す'}</button>
      </div>
      <div className="stage-input-area" id="stage-text-input" hidden={!textOpen}>
        <TextComposer disabled={!props.canText || props.busy || props.active || props.starting} onSend={props.onSend} />
        <p>{props.active ? '文字入力は音声会話を終了すると使えます。' : !props.canText ? '接続設定からOllamaを準備してください。' : 'Enterで送信 · Shift + Enterで改行'}</p>
      </div>
      <p className="stage-connection">
        {props.notice || (props.canVoice ? 'マイクは「音声で話す」を押したときだけ使います。' : '音声会話にはローカルサービスの接続が必要です。')}
        {(!props.canVoice || props.notice) && <button onClick={openSettings}>接続設定</button>}
      </p>
    </main>

    <footer className="stage-footer"><span>VOICEVOX:ずんだもん</span>
      <span>ローカル実行 · 音声割り込みは停止ボタンで</span></footer>

    <dialog ref={settingsRef} className="stage-modal" aria-labelledby="stage-settings-title">
      <div className="stage-modal__heading"><h2 id="stage-settings-title">接続と設定</h2>
        <button onClick={() => settingsRef.current?.close()} aria-label="設定を閉じる">閉じる</button></div>
      <p className="stage-modal__lead">このWeb版は、お使いのPCのAI・音声サービスに接続します。</p>
      <div onClick={(event) => {
        if (event.target instanceof HTMLButtonElement && event.target.matches('.readiness-panel__primary') && !event.target.disabled) {
          settingsRef.current?.close()
        }
      }}>{props.settings}</div>
      <p className="stage-modal__note"><a href="?view=companion">従来の常駐ビューを開く</a>（PiP・旧アトラス）</p>
      <p className="stage-modal__note">応答本文は「会話の履歴」で確認できます。自由会話の文脈は音声と文字で別々ですが、台本の進行位置は共通です。</p>
    </dialog>
    <dialog ref={historyRef} className="stage-modal stage-modal--history" aria-labelledby="stage-history-title">
      <div className="stage-modal__heading"><h2 id="stage-history-title">会話の履歴</h2>
        <button onClick={() => historyRef.current?.close()} aria-label="履歴を閉じる">閉じる</button></div>
      <MessageList messages={props.messages} />
    </dialog>
  </div>
}
