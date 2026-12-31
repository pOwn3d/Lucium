// Surfaces of the new interface (design handoff § 4.6 to 4.9 and 4.11 to 4.13): sheet, popover, dialog, banner, list row, empty state.
// The tooltip (§ 4.10) is the one of the application (../tooltip.ts), which IconButton uses. Texts come in as properties.

import { useEffect, useId, useRef, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { isLeaveKey } from '@shared/panel-keys'
import type { BubbleAlign, BubbleSide } from '@shared/anchored-bubble'
import type { PlusAnchor } from '@shared/plus-menu'
import { AnchoredBubble } from '../templates/AnchoredBubble'
import { useFocusScope } from '../templates/useFocusScope'
import { Button } from './controls'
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
  '.lu-sheet-tools input:not(:disabled)',
  '.lu-sheet-foot > .lu-btn:last-of-type'
] as const

export interface SheetProps {
  /** 640 for a list (the default), 880 for a large sheet, 520 for a form, 420 to type or confirm; 300 (translation), 420 (phrase of the lock), 440 (first launch) and 460 (update, data of a newer version, permissions of an extension: § 14) are the ones the handoff names. */
  width?: 300 | 340 | 420 | 440 | 460 | 520 | 640 | 760 | 880
  /** A stable name for the checks that drive the window (what the sheet says changes with the language). */
  name?: string
  /** A work is under way: the dialog says so, and the layer then does not close it on a stray Escape or click. */
  busy?: boolean
  /** The icon before the title. Without one (and without a glyph) the header is the title alone. */
  icon?: string
  /** A sheet that warns (§ 14, « Ces données viennent de Lucium {version} »): its icon takes the colour of the gravity. */
  gravity?: Gravity
  title: string
  /** The sheet interrupts with a question: an alert dialog, whose body is read out with its title, as in `Dialog`. */
  alert?: boolean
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
  /** Escape, when it is to do less than the cancel button. Default: `onCancel`. */
  onEscape?: () => void
  onSubmit?: () => void
  /** A glyph of the templates drawn in place of `icon`, for the editors that still bring their own. */
  glyph?: ReactNode
  /** A class and a style of the window itself, for the sheet that hands its own (a hue, a width of its own). */
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

export function Sheet({ width = 640, name, busy, icon, gravity, title, alert, count, tools, filters, footStart, actions, onCancel, onEscape, onSubmit, glyph, className, style, children }: SheetProps) {
  const root = useRef<HTMLFormElement>(null)
  const titleId = useId()
  const bodyId = useId()
  useFocusScope(root, { trap: true, initial: SHEET_FOCUS, quiet: true })
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    onSubmit?.()
  }
  return (
    <div className="lu lu-scrim">
      <form ref={root} className={className ? `lu lu-sheet ${className}` : 'lu lu-sheet'} style={style} data-width={width} data-sheet={name} role={alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby={titleId} aria-describedby={alert ? bodyId : undefined} aria-busy={busy || undefined} onSubmit={submit} onKeyDown={leaveOnEscape(onEscape ?? onCancel)} noValidate>
        <header className="lu-sheet-head">
          {glyph ? (
            <span className="tk-glyph" aria-hidden="true">
              {glyph}
            </span>
          ) : !icon ? null : gravity ? (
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
        <div id={alert ? bodyId : undefined} className="lu-sheet-body">{children}</div>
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
  /** A request of a site (mock-up W02): the icon in a tile of the soft accent, and the text aligned with the title. */
  tile?: boolean
  title: ReactNode
  /** The link on the right of the header. */
  link?: ReactNode
  /** Only for a request: "Refuse" and "Allow". */
  foot?: ReactNode
  onClose: () => void
  /** A glyph of the templates drawn in place of `icon`, and a class of the popover itself. */
  glyph?: ReactNode
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

export function Popover({ anchor, side, align, wide, narrow, icon, tile, title, link, foot, onClose, glyph, className, style, children }: PopoverProps) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useFocusScope(root, { quiet: true })
  useEffect(() => {
    const outside = (event: PointerEvent): void => {
      if (!root.current?.contains(event.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [onClose])
  return (
    <AnchoredBubble anchor={anchor} side={side} align={align}>
      <div ref={root} className={`lu lu-popover${wide ? ' wide' : ''}${narrow ? ' narrow' : ''}${icon || glyph ? ' with-icon' : ''}${tile ? ' tiled' : ''}${className ? ` ${className}` : ''}`} style={style} role="dialog" aria-labelledby={titleId} onKeyDown={leaveOnEscape(onClose)}>
        <header className="lu-popover-head">
          {glyph ? (
            <span className="tk-glyph" aria-hidden="true">
              {glyph}
            </span>
          ) : (
            icon && <Icon name={icon} />
          )}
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
  /** A text, or a text with the key that answers it (a `<kbd>` after the words). */
  cancelLabel?: ReactNode
  confirmLabel: ReactNode
  /** Where the focus starts. By default on "Cancel" when the dialog destroys (`danger`), else on the main action; `cancel` asks for the safe button when a stray Enter would grant something. */
  focus?: 'cancel' | 'confirm'
  onCancel: () => void
  onConfirm: () => void
  children?: ReactNode
}

export interface TiledDialogProps {
  /** A stable name for the checks that drive the window. */
  name: string
  /** A class of the dialog itself, for what is its own. */
  className?: string
  /** `destroy`: the tile is red; `question`: the accent. */
  tone: 'question' | 'destroy'
  /** An icon of src/renderer/ui/icons. */
  icon: string
  title: string
  /** The foot: the caller draws its buttons, in their order. */
  foot: ReactNode
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
  children?: ReactNode
}

/** The dialog of a question of Lucium itself: a tile at the left of the title, the text aligned with it, and a foot of the caller's (AskSheet.tsx). */
export function TiledDialog({ name, className, tone, icon, title, foot, onKeyDown, children }: TiledDialogProps) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const textId = useId()
  useFocusScope(root, { trap: true })
  return (
    <div className="lu lu-scrim">
      <div ref={root} className={className ? `lu lu-dialog ask ${className}` : 'lu lu-dialog ask'} data-dialog={name} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={textId} onKeyDown={onKeyDown}>
        <span className={`ask-tile ${tone}`} aria-hidden="true">
          <Icon name={icon} />
        </span>
        <h2 id={titleId}>{title}</h2>
        <div id={textId} className="lu-dialog-text">
          {children}
        </div>
        <footer>{foot}</footer>
      </div>
    </div>
  )
}

/** One question before an action that matters. When it destroys (`danger`), the focus starts on "Cancel". */
export function Dialog({ gravity, name, title, from, cancelLabel, confirmLabel, focus, onCancel, onConfirm, children }: DialogProps) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const textId = useId()
  const destroys = gravity === 'danger'
  const onCancelFirst = cancelLabel ? (focus ?? (destroys ? 'cancel' : 'confirm')) === 'cancel' : false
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
            <Button dataAction="cancel" onClick={onCancel} autoFocus={onCancelFirst}>
              {cancelLabel}
            </Button>
          )}
          <Button dataAction="confirm" variant={destroys ? 'danger' : 'primary'} onClick={onConfirm} autoFocus={!onCancelFirst}>
            {confirmLabel}
          </Button>
        </footer>
      </div>
    </div>
  )
}

/** `actions`: what can be done at once about what the banner says, as words at its right. `className` and `role` are those of the place that shows it. */
export function Banner({ gravity, actions, className, role, children }: { gravity: Gravity; actions?: ReactNode; className?: string; role?: 'status'; children: ReactNode }) {
  return (
    <div className={`lu lu-banner ${gravity}${className ? ` ${className}` : ''}`} role={role}>
      <span className={`lu-gravity ${gravity}`}>
        <Icon name={GRAVITY_ICON[gravity]} />
      </span>
      <div>{children}</div>
      {actions && <span className="lu-banner-actions">{actions}</span>}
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
  /** The action is on every row, not on the selected one alone (the lists of the planches C). */
  actionAlways?: boolean
  onSelect: () => void
  onOpen?: () => void
}

export function ListRow({ icon, title, subtitle, meta, selected, action, actionAlways, onSelect, onOpen }: ListRowProps) {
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
      {(selected || actionAlways) && action}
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
