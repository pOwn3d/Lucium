// The messages (design handoff § 4.9): at the bottom left of the page area, never on the sidebar. The rule of the queue is shared/message-queue.ts; the time
// of each message stops while the pointer or the focus is on it (shared/toast.ts). Texts come in as properties.

import { useEffect, useRef } from 'react'
import { messageDurationMs, type Message } from '@shared/message-queue'
import { NoticeTimer } from '@shared/toast'
import { useNoticeHold } from '../notice-hold'
import { tipProps } from '../tooltip'
import { Icon } from './Icon'
import './ui.css'

export interface MessagesProps {
  messages: readonly Message[]
  /** The time ran out, or the cross was pressed. */
  onDismiss: (id: number) => void
  /** The button of a message was pressed; the message goes. */
  onAction: (id: number) => void
  /** The name of the cross. */
  closeLabel: string
}

function MessageRow({ message, onDismiss, onAction, closeLabel }: { message: Message } & Omit<MessagesProps, 'messages'>) {
  const timer = useRef<NoticeTimer | null>(null)
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss
  const { id, action: words } = message
  useEffect(() => {
    const own = new NoticeTimer(messageDurationMs({ action: words }), () => dismiss.current(id)).start()
    timer.current = own
    return () => own.cancel()
  }, [id, words])
  const hold = useNoticeHold((held) => (held ? timer.current?.hold() : timer.current?.release()))
  return (
    <div className="lu lu-message" role={message.failure ? 'alert' : 'status'} {...hold} onKeyDown={(event) => event.key === 'Escape' && onDismiss(message.id)}>
      <span className="lu-message-text">{message.text}</span>
      {message.action && (
        <button type="button" className="lu-message-action" onClick={() => onAction(message.id)}>
          {message.action}
        </button>
      )}
      <button type="button" className="lu-message-close" aria-label={closeLabel} {...tipProps(closeLabel)} onClick={() => onDismiss(message.id)}>
        <Icon name="close" />
      </button>
    </div>
  )
}

/** The stack: the oldest on top, the newest at the bottom. */
export function Messages({ messages, ...rest }: MessagesProps) {
  return (
    <div className="lu-messages">
      {messages.map((message) => (
        <MessageRow key={message.id} message={message} {...rest} />
      ))}
    </div>
  )
}
