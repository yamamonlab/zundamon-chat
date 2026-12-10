import { useState, type FormEvent, type KeyboardEvent } from "react"

interface ChatInputProps {
  onSend: (text: string) => void
  disabled: boolean
  isListening: boolean
  isTranscribing: boolean
  whisperConnected: boolean
  whisperBackendLabel?: string
  onMicToggle: () => void
  onRealtimeToggle?: () => void
  isRealtimeActive?: boolean
  isRealtimeDisabled?: boolean
}

export function ChatInput({ onSend, disabled, isListening, isTranscribing, whisperConnected, whisperBackendLabel, onMicToggle, onRealtimeToggle, isRealtimeActive, isRealtimeDisabled }: ChatInputProps) {
  const [text, setText] = useState("")

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault()
    const trimmed = text.trim()
    if (trimmed === "" || disabled) return
    onSend(trimmed)
    setText("")
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === "Enter" && e.shiftKey === false) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  const placeholder = isTranscribing
    ? "文字起こし中..."
    : isListening
      ? "聞いてるのだ...（もう一度押すと停止）"
      : disabled
        ? "ずんだもんが話中なのだ..."
        : "メッセージを入力..."

  const textareaClass = "chat-input__textarea" + (isListening ? " chat-input__textarea--listening" : "")
  const micClass = "chat-input__mic"
    + (isListening ? " chat-input__mic--active" : "")
    + (whisperConnected ? "" : " chat-input__mic--disconnected")
  const realtimeClass = "chat-input__realtime" + (isRealtimeActive ? " chat-input__realtime--active" : "")
  const backendClass = "chat-input__backend " + (whisperConnected ? "chat-input__backend--ok" : "chat-input__backend--ng")

  return (
    <div className="chat-input-wrap">
      <form className="chat-input" onSubmit={handleSubmit}>
        <textarea
          className={textareaClass}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || isListening || isTranscribing}
          rows={1}
        />
        <button
          type="button"
          className={micClass}
          onClick={onMicToggle}
          disabled={(disabled && isListening === false) || Boolean(isRealtimeActive)}
          title={isListening ? "停止して文字起こし" : whisperConnected ? "マイク入力" : "Whisper未接続（クリックで詳細）"}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
            <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
          </svg>
        </button>
        {onRealtimeToggle && (
          <button
            type="button"
            className={realtimeClass}
            onClick={onRealtimeToggle}
            disabled={Boolean(isRealtimeDisabled) && isRealtimeActive !== true}
            title={isRealtimeActive ? "リアルタイム会話を終了" : "リアルタイム音声会話を開始"}
          >
            {isRealtimeActive ? (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 01-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 00-2.67-1.85.996.996 0 01-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56a.977.977 0 00-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z" />
              </svg>
            )}
          </button>
        )}
        <button
          className="chat-input__send"
          type="submit"
          disabled={disabled || text.trim() === "" || isListening}
        >
          送信
        </button>
      </form>
      <div className="chat-input__meta">
        <span className={backendClass}>
          Whisper: {whisperConnected ? "connected" : "disconnected"}
        </span>
        <span className="chat-input__backend-label">
          Backend: {whisperBackendLabel || "unknown"}
        </span>
      </div>
    </div>
  )
}
