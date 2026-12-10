import { useEffect, useRef } from 'react'
import type { ChatMessage } from '../types'

interface MessageListProps {
  messages: ChatMessage[]
}

export function MessageList({ messages }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  return (
    <div className="message-list">
      {messages.length === 0 && (
        <div className="message-list__empty">
          ずんだもん「何か話しかけてほしいのだ！」
        </div>
      )}
      {messages.map((msg) => (
        <div key={msg.id} className={`message message--${msg.role}`}>
          <div className="message__role">
            {msg.role === 'user' ? 'あなた' : 'ずんだもん'}
          </div>
          <div className="message__content">{msg.content}</div>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  )
}
