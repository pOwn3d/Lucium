// The messages (design handoff § 4.9): at the bottom left of the page area, never on the sidebar. The rule of the queue is shared/message-queue.ts; the time
// of each message stops while the pointer or the focus is on it (shared/toast.ts). Texts come in as properties. Where the clock is the shell's (the notice of
// the window, shown by renderer/messages.tsx), `onHold` is given: the rows run no clock of their own and only say when they are held.

import { useEffect, useRef, type CSSProperties } from 'react'
import { messageDurationMs, type Message } from '@shared/message-queue'
import { t } from '@shared/i18n'
import { NoticeTimer } from '@shared/toast'
import { useNoticeHold } from '../notice-hold'
import { tipProps } from '../tooltip'
import { Icon } from './Icon'
import './ui.css'

export interface MessagesProps {
  messages: readonly Message[]
  /** The time ran out, or the cross was pressed. */
  onDismiss: (id: number) => void
  /** The button of a message was pressed (`second`: the one after it); the message goes. */
  onAction: (id: number, second?: boolean) => void
  /** The clock is kept elsewhere: the pointer or the focus came onto the message (true) or left it. Without it, each row keeps its own time. */
  onHold?: (id: number, held: boolean) => void
  /** The name of the cross. */
  closeLabel: string
  /** « Message suivant » on a card that has others waiting behind it. */
  onNext?: (id: number) => void
  /** « Plus tard » on a card that has no second button of its own: it goes now and comes back with the next one. */
  onLater?: (id: number) => void
}

/** How far a job is, from 0 to 1. */
function progressShare({ done, total }: { done: number; total: number }): number {
  return total > 0 ? Math.min(1, Math.max(0, done / total)) : 0
}

function MessageRow({ message, onDismiss, onAction, onHold, closeLabel, onNext, onLater }: { message: Message } & Omit<MessagesProps, 'messages'>) {
  const timer = useRef<NoticeTimer | null>(null)
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss
  const { id, action: words } = message
  const kept = onHold !== undefined
  useEffect(() => {
    if (kept) return
    const own = new NoticeTimer(messageDurationMs({ action: words }), () => dismiss.current(id)).start()
    timer.current = own
    return () => own.cancel()
  }, [id, words, kept])
  const hold = useNoticeHold((held) => (onHold ? onHold(id, held) : held ? timer.current?.hold() : timer.current?.release()))
  // The second action may be the cross itself (« Ne plus me le dire »): named and answered as such, and there is no other.
  const cross = message.secondAsCross && message.second ? message.second : closeLabel
  // A confirmation has nothing to press; a message with a button keeps its cross whatever it says.
  const done = message.done === true && !message.action
  if (message.body !== undefined) {
    return (
      <div className={`lu lu-message card${message.attention ? ' attention' : ''}`} role={message.failure ? 'alert' : 'status'} {...hold} onKeyDown={(event) => event.key === 'Escape' && onDismiss(message.id)}>
        <span className="lu-message-mark" aria-hidden="true">
          <Icon name={message.attention ? 'danger' : 'info'} />
        </span>
        <button type="button" className="lu-message-close" aria-label={cross} {...tipProps(cross)} onClick={() => (message.secondAsCross ? onAction(message.id, true) : onDismiss(message.id))}>
          <Icon name="close" />
        </button>
        <b className="lu-message-title">{message.full ?? message.text}</b>
        <p className="lu-message-body">{message.body}</p>
        <div className="lu-message-buttons">
          {message.second && !message.secondAsCross && (
            <button type="button" className="lu lu-btn secondary" onClick={() => onAction(message.id, true)}>
              {message.second}
            </button>
          )}
          {onLater && !(message.second && !message.secondAsCross) && (
            <button type="button" className="lu lu-btn secondary" onClick={() => onLater(message.id)}>
              {t('messages.plus-tard')}
            </button>
          )}
          {message.action && (
            <button type="button" className="lu lu-btn primary" onClick={() => onAction(message.id)}>
              {message.action}
            </button>
          )}
        </div>
        {message.waiting && message.waiting.total > 1 && onNext && (
          <div className="lu-message-waiting">
            <span>{t('messages.position', { current: message.waiting.current, total: message.waiting.total })}</span>
            <button type="button" className="lu lu-btn secondary" onClick={() => onNext(message.id)}>
              {t('messages.suivant')}
            </button>
          </div>
        )}
      </div>
    )
  }
  return (
    <div className={`lu lu-message${message.attention ? ' attention' : ''}${message.whole ? ' whole' : ''}`} role={message.failure ? 'alert' : 'status'} aria-label={message.full} {...hold} onKeyDown={(event) => event.key === 'Escape' && onDismiss(message.id)}>
      {done && (
        <span className="lu-message-done" aria-hidden="true">
          <Icon name="check" />
        </span>
      )}
      {message.attention && (
        <span className="lu-message-warning" aria-hidden="true">
          <Icon name="danger" />
        </span>
      )}
      <span className="lu-message-text">{message.text}</span>
      {message.action && (
        <button type="button" className="lu-message-action" onClick={() => onAction(message.id)}>
          {message.action}
        </button>
      )}
      {message.second && !message.secondAsCross && (
        <button type="button" className="lu-message-action" onClick={() => onAction(message.id, true)}>
          {message.second}
        </button>
      )}
      {!done && (
        <button type="button" className="lu-message-close" aria-label={cross} {...tipProps(cross)} onClick={() => (message.secondAsCross ? onAction(message.id, true) : onDismiss(message.id))}>
          <Icon name="close" />
        </button>
      )}
      {message.progress && <span className="lu-message-progress" aria-hidden="true" style={{ '--lu-progress': progressShare(message.progress) } as CSSProperties} />}
    </div>
  )
}

/** The stack: the oldest on top, the newest at the bottom. It is a live region and is always there (the view of the notice keeps it empty): a message that arrives inside it is announced. */
export function Messages({ messages, ...rest }: MessagesProps) {
  return (
    <div className="lu-messages" aria-live="polite">
      {messages.map((message) => (
        <MessageRow key={message.id} message={message} {...rest} />
      ))}
    </div>
  )
}
