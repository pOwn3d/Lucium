// Surfaces of the new interface (design handoff § 4.6 to 4.9 and 4.11 to 4.13): sheet, popover, dialog, messages, banner, list row, empty state.
// The tooltip (§ 4.10) is the one of the application (../tooltip.ts), which IconButton uses. Texts come in as properties.

import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { isLeaveKey } from '@shared/panel-keys'
import type { BubbleAlign, BubbleSide } from '@shared/anchored-bubble'
import type { PlusAnchor } from '@shared/plus-menu'
import { ToastClock, toastDurationMs } from '@shared/toast'
import { pushMessage } from '@shared/ui-logic'
import { AnchoredBubble } from '../templates/AnchoredBubble'
import { useFocusScope } from '../templates/useFocusScope'
import { Button, IconButton } from './controls'
import { Icon } from './Icon'
import './ui.css'

/** Escape leaves the surface, which then keeps the key to itself. */
const leaveOnEscape = (leave: () => void) => (event: KeyboardEvent): void => {
  if (!isLeaveKey(event.nativeEvent)) return
  event.preventDefault()
  event.stopPropagation()
  leave()
}

/** Where a sheet starts (§ 4.6): what asks for the focus, else the first field, else the search, else the main action, the last button of the foot. */
const SHEET_FOCUS = [
  '[data-autofocus]',
  '.lu-sheet-body :is(input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), textarea, select):not(:disabled)',
  '.lu-sheet-tools input',
  '.lu-sheet-foot > .lu-btn:last-of-type'
] as const

export interface SheetProps {
  /** 400 to type or confirm, 560 for a list, 720 for a tool with a preview; 300 (translation), 420 (phrase of the lock), 440 (first launch) and 460 (update, data of a newer version, permissions of an extension: § 14) are the ones the handoff names. */
  width?: 300 | 400 | 420 | 440 | 460 | 560 | 720
  /** A stable name for the checks that drive the window (what the sheet says changes with the language). */
  name?: string
  /** A work is under way: the dialog says so, and the layer then does not close it on a stray Escape or click. */
  busy?: boolean
  icon: string
  /** A sheet that warns (§ 14, « Ces données viennent de Lucium {version} »): its icon takes the colour of the gravity. */
  gravity?: Gravity
  title: string
  count?: string
  /** The right of the header: a search field, an info button. */
  tools?: ReactNode
  /** Under the header: a segmented selector. */
  filters?: ReactNode
  /** The left of the foot: a secondary action as a text button. */
  footStart?: ReactNode
  /** The right of the foot: "Cancel" then the main action, or "Close" alone. */
  actions: ReactNode
  onCancel: () => void
  onSubmit?: () => void
  children?: ReactNode
}

export function Sheet({ width = 560, name, busy, icon, gravity, title, count, tools, filters, footStart, actions, onCancel, onSubmit, children }: SheetProps) {
  const root = useRef<HTMLFormElement>(null)
  const titleId = useId()
  useFocusScope(root, { trap: true, initial: SHEET_FOCUS })
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    onSubmit?.()
  }
  return (
    <div className="lu lu-scrim">
      <form ref={root} className="lu lu-sheet" data-width={width} data-sheet={name} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={busy || undefined} onSubmit={submit} onKeyDown={leaveOnEscape(onCancel)} noValidate>
        <header className="lu-sheet-head">
          {gravity ? (
            <span className={`lu-gravity ${gravity}`}>
              <Icon name={icon} />
            </span>
          ) : (
            <Icon name={icon} />
          )}
          <h2 id={titleId}>{title}</h2>
          {count && <span className="lu-counter">{count}</span>}
          {tools && <span className="lu-sheet-tools">{tools}</span>}
        </header>
        {filters && <div className="lu-sheet-filters">{filters}</div>}
        <div className="lu-sheet-body">{children}</div>
        <footer className="lu-sheet-foot">
          {footStart && <span className="lu-foot-start">{footStart}</span>}
          {actions}
        </footer>
      </form>
    </div>
  )
}

export interface PopoverProps {
  anchor: PlusAnchor
  side?: BubbleSide
  align?: BubbleAlign
  /** A request of a site is a little wider. */
  wide?: boolean
  /** 240 px: the popover of proportions of a split view (SPEC § 18.5). */
  narrow?: boolean
  /** The icon before the title (18 px, § 10: a request of a site says what it is about). */
  icon?: string
  title: string
  /** The link on the right of the header. */
  link?: ReactNode
  /** Only for a request: "Refuse" and "Allow". */
  foot?: ReactNode
  onClose: () => void
  children?: ReactNode
}

export function Popover({ anchor, side, align, wide, narrow, icon, title, link, foot, onClose, children }: PopoverProps) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useFocusScope(root)
  useEffect(() => {
    const outside = (event: PointerEvent): void => {
      if (!root.current?.contains(event.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [onClose])
  return (
    <AnchoredBubble anchor={anchor} side={side} align={align}>
      <div ref={root} className={`lu lu-popover${wide ? ' wide' : ''}${narrow ? ' narrow' : ''}${icon ? ' with-icon' : ''}`} role="dialog" aria-labelledby={titleId} onKeyDown={leaveOnEscape(onClose)}>
        <header className="lu-popover-head">
          {icon && <Icon name={icon} />}
          <h2 id={titleId}>{title}</h2>
          {link}
        </header>
        <div className="lu-popover-body">{children}</div>
        {foot && <footer className="lu-popover-foot">{foot}</footer>}
      </div>
    </AnchoredBubble>
  )
}

export type Gravity = 'info' | 'attention' | 'danger' | 'succes'

/** A gravity is never told by its colour alone: each has its icon. */
const GRAVITY_ICON: Record<Gravity, string> = { info: 'info', attention: 'warning', danger: 'danger', succes: 'check' }

export interface DialogProps {
  gravity: Gravity
  /** A stable name for the checks that drive the window (what the dialog says changes with the language). */
  name?: string
  /** The question itself. */
  title: string
  /** Above the title, when the title is the text of a dialog a web page wrote (§ 4.8): "{site} asks:". */
  from?: string
  cancelLabel?: string
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => void
  children?: ReactNode
}

/** One question before an action that matters. When it destroys (`danger`), the focus starts on "Cancel". */
export function Dialog({ gravity, name, title, from, cancelLabel, confirmLabel, onCancel, onConfirm, children }: DialogProps) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const textId = useId()
  const destroys = gravity === 'danger'
  useFocusScope(root, { trap: true })
  return (
    <div className="lu lu-scrim">
      <div ref={root} className="lu lu-dialog" data-dialog={name} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={textId} onKeyDown={leaveOnEscape(onCancel)}>
        <span className={`lu-gravity ${gravity}`}>
          <Icon name={GRAVITY_ICON[gravity]} size={20} />
        </span>
        {from && <p className="lu-dialog-from">{from}</p>}
        <h2 id={titleId}>{title}</h2>
        <div id={textId} className="lu-dialog-text">
          {children}
        </div>
        <footer>
          {cancelLabel && (
            <Button dataAction="cancel" onClick={onCancel} autoFocus={destroys}>
              {cancelLabel}
            </Button>
          )}
          <Button dataAction="confirm" variant={destroys ? 'danger' : 'primary'} onClick={onConfirm} autoFocus={!destroys}>
            {confirmLabel}
          </Button>
        </footer>
      </div>
    </div>
  )
}

export interface MessageData {
  id: string
  /** One line, 60 characters at most. */
  text: string
  failure?: boolean
  action?: { label: string; run: () => void }
}

/** One message: it leaves after its time, which stops while the pointer or the focus is on it. */
export function Message({ message, closeLabel, onClose }: { message: MessageData; closeLabel: string; onClose: (id: string) => void }) {
  const clock = useRef(new ToastClock())
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const holds = useRef({ pointer: false, focus: false })
  const close = useRef(onClose)
  close.current = onClose
  const { id, action } = message
  const hasAction = Boolean(action)
  useEffect(() => {
    const ms = toastDurationMs(hasAction)
    clock.current.start(ms, Date.now())
    timer.current = setTimeout(() => close.current(id), ms)
    return () => clearTimeout(timer.current)
  }, [id, hasAction])
  const hold = (what: 'pointer' | 'focus', on: boolean): void => {
    holds.current[what] = on
    if (holds.current.pointer || holds.current.focus) {
      if (clock.current.hold(Date.now())) clearTimeout(timer.current)
      return
    }
    const left = clock.current.release(Date.now())
    if (left !== null) timer.current = setTimeout(() => close.current(id), left)
  }
  return (
    <div
      className="lu lu-message"
      role={message.failure ? 'alert' : 'status'}
      onPointerEnter={() => hold('pointer', true)}
      onPointerLeave={() => hold('pointer', false)}
      onFocus={() => hold('focus', true)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && hold('focus', false)}
    >
      {message.failure && <Icon name="warning" />}
      <span className="lu-message-text">{message.text}</span>
      {action && (
        <button type="button" className="lu-message-action" onClick={action.run}>
          {action.label}
        </button>
      )}
      <IconButton icon="close" label={closeLabel} onClick={() => onClose(id)} />
    </div>
  )
}

/** The stack at the bottom left of the page area, never over the sidebar: the host places it, it shows three at most. */
export function Messages({ messages, closeLabel, onClose }: { messages: readonly MessageData[]; closeLabel: string; onClose: (id: string) => void }) {
  return (
    <div className="lu lu-messages">
      {messages.reduce<MessageData[]>(pushMessage, []).map((message) => (
        <Message key={message.id} message={message} closeLabel={closeLabel} onClose={onClose} />
      ))}
    </div>
  )
}

export function Banner({ gravity, children }: { gravity: Gravity; children: ReactNode }) {
  return (
    <div className={`lu lu-banner ${gravity}`}>
      <span className={`lu-gravity ${gravity}`}>
        <Icon name={GRAVITY_ICON[gravity]} />
      </span>
      <div>{children}</div>
    </div>
  )
}

export interface ListRowProps {
  /** The icon of the site, 18 px. */
  icon?: ReactNode
  title: string
  subtitle?: string
  /** Time, size. */
  meta?: string
  selected?: boolean
  /** Shown on the selected row only; the keyboard reaches it by choosing the row. */
  action?: ReactNode
  onSelect: () => void
  onOpen?: () => void
}

export function ListRow({ icon, title, subtitle, meta, selected, action, onSelect, onOpen }: ListRowProps) {
  return (
    <div className={selected ? 'lu lu-row selected' : 'lu lu-row'}>
      <button type="button" className="lu-row-main" aria-current={selected || undefined} onFocus={onSelect} onClick={onSelect} onDoubleClick={onOpen} onKeyDown={(event) => event.key === 'Enter' && onOpen && (event.preventDefault(), onOpen())}>
        {icon && <span className="lu-row-icon">{icon}</span>}
        <span className="lu-row-text">
          <span className="lu-row-title">{title}</span>
          {subtitle && <span className="lu-row-sub">{subtitle}</span>}
        </span>
        {meta && <span className="lu-row-meta">{meta}</span>}
      </button>
      {selected && action}
    </div>
  )
}

export function EmptyState({ icon, title, children, action }: { icon: string; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="lu lu-empty">
      <span className="lu-empty-tile">
        <Icon name={icon} size={20} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  )
}
