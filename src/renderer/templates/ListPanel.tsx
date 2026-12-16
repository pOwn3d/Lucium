// The template of the panels of a list. Six panels are built on it: history, archive, spaces, notes, sessions and bookmarks. The frame is the same
// in each; a panel brings its rows. The other panels of a list (downloads, passwords, cookies, read later, site data) still draw their own
// frame: they have none of what is listed below unless they do it themselves.
//
//   <ListPanel
//     icon={<ArchiveGlyph />} title="Archive" count={items.length} onDone={close}
//     search={{ value: filter, onChange: setFilter, label: 'Filtrer l’archive' }}
//     footStart={<button className="tk-btn quiet danger" …>Vider l’archive</button>}
//     undo={undo.panel}
//   >
//     <ListGroup title="Aujourd’hui"><ListRow title="…" subtitle="…" onOpen={…} actions={<button …/>} /></ListGroup>
//   </ListPanel>
//
// What the frame does for every panel built on it: Escape and "Terminé" close it, ⌘Z takes the last deletion back (useUndoQueue), the arrows go from row to row,
// Return in the search opens the first result (`search.onSubmit`). The frame is the sheet of the redesign (handoff § 4.6 and § 9): its root carries `lu`,
// which gives it the tokens of the new interface; the header is an icon, a title and a counter in plain text; the foot ends with "Fermer".

import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { t } from '@shared/i18n'
import { listPanelKey, nextRowIndex } from '@shared/panel-keys'
import { useNoticeHold } from '../notice-hold'
import { getKeyPlatform } from '@shared/i18n'
import { commandPress } from '@shared/platform'
import { radioGroupKeys } from '../radio-keys'
import { Button } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { SearchGlyph } from './glyphs'
import './primitives.css'
import './list-panel.css'

export interface ListSearch {
  value: string
  onChange: (value: string) => void
  /** The name of the field for assistive technology: the full sentence; the placeholder is « Rechercher » alone, the title of the panel says what is searched (SPEC § 20.5). */
  label: string
  /** The list is empty: the field stays where it is, so that the sheet keeps its shape, and takes nothing. */
  disabled?: boolean
  /** The field does not take the focus on opening: the sheet has a field of its own that does. */
  noFocus?: boolean
  /** Return in the field: open the first result. `modified` is ⌘Return (Ctrl on other systems), a different way of opening it. */
  onSubmit?: (modified: boolean) => void
}

export interface ListPanelProps {
  title: string
  /** The icon of the panel: the name of an icon of src/renderer/ui/icons (16 px, in the colour of the secondary text), or a glyph. */
  icon: ReactNode | string
  count?: number | string
  /**
   * The hue of the space. Kept so that the panels that pass it keep compiling: since the redesign the accent is one colour and the colour of the space
   * is carried by the sidebar (handoff § 0), so the panel no longer takes it.
   */
  hue?: number
  /** 640 for a list (the default), 880 for a tool with a preview (the bookmarks). */
  width?: 640 | 880
  /** A class of the panel itself, for what is its own. */
  className?: string
  search?: ListSearch
  /** One action in the header, next to the search ("Ajouter la page"). */
  action?: ReactNode
  /** The filter chips under the header (`tk-chip` buttons with `aria-pressed`), and their name. */
  filters?: ReactNode
  filtersLabel?: string
  /**
   * `radiogroup` when exactly one chip is chosen at a time (« Cette page / Cet espace / Toutes »): the chips are then `role="radio"` with
   * `aria-checked`, one stop of Tab, and the arrows (Home, End) move and choose, as in any group of radios.
   */
  filtersRole?: 'radiogroup'
  /** `loading` shows a static skeleton and says so; `error` says what went wrong, with a retry. */
  state?: 'ready' | 'loading' | 'error'
  statusText?: string
  onRetry?: () => void
  /** The secondary action of the panel, on the left of the foot, as a text button (in red when it erases). */
  footStart?: ReactNode
  /** The main action of the panel when it has one (« Nouvelle note »): it stands on the right of « Fermer », which is then a plain button. */
  primary?: ReactNode
  /** An option that belongs to the foot, before "Terminé" ("Restaurer dans un nouvel espace"). */
  footOption?: ReactNode
  doneLabel?: string
  /** "Terminé" and Escape. */
  onDone: () => void
  /** The notice that takes the last deletion back, for eight seconds (`onHold`: the time stops while the pointer or the focus is on it). */
  undo?: { message: string; onUndo: () => void; onHold?: (held: boolean) => void } | null
  children?: ReactNode
}

/** The notice of the last deletion: its time is kept by whoever made the deletion, and waits while the pointer or the focus is on it. */
function UndoNotice({ undo }: { undo: { message: string; onUndo: () => void; onHold?: (held: boolean) => void } }) {
  const hold = useNoticeHold(undo.onHold)
  // The key of the notice is drawn for the system the window runs on (told to the texts with the snapshot); not told, no key is drawn.
  const platform = getKeyPlatform()
  return (
    <div className="lp-undo lu" role="status" {...hold}>
      <span>{undo.message}</span>
      <button type="button" className="tk-btn" onClick={undo.onUndo}>
        {t('templates.annuler')}
        {platform && (
          <>
            {' '}
            <kbd className="tk-kbd">{commandPress('Z', platform)}</kbd>
          </>
        )}
      </button>
    </div>
  )
}

/** The rows of the panel that the arrows go through: the main button of each. */
const rowButtons = (root: HTMLElement): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>('.lp-main:not(:disabled)'))

const isField = (target: EventTarget): boolean => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement

export function ListPanel({ title, icon, count, width = 640, className, search, action, filters, filtersLabel, filtersRole, state = 'ready', statusText, onRetry, footStart, primary, footOption, doneLabel, onDone, undo, children }: ListPanelProps) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId()
  // An empty list takes its search away from the keyboard: the focus goes to the button that fills it, when the panel has one.
  const searchOff = search?.disabled === true
  useEffect(() => {
    if (searchOff) root.current?.querySelector<HTMLElement>('.lp-foot [data-autofocus]')?.focus()
  }, [searchOff])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const action = listPanelKey(event.nativeEvent, isField(event.target), undo != null)
    if (!action) return
    if (action.type === 'close') {
      // The panel owns Escape while it is open: the host must not close it a second time.
      event.stopPropagation()
      return onDone()
    }
    if (action.type === 'undo') {
      event.preventDefault()
      return undo?.onUndo()
    }
    if (!root.current) return
    const rows = rowButtons(root.current)
    const target = rows[nextRowIndex(rows.indexOf(document.activeElement as HTMLElement), rows.length, action.key)]
    if (!target) return
    event.preventDefault()
    target.focus()
    target.scrollIntoView?.({ block: 'nearest' })
  }

  return (
    <div
      ref={root}
      className={['lp tk-panel lu', className].filter(Boolean).join(' ')}
      data-width={width}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-busy={state === 'loading' ? true : undefined}
      onKeyDown={onKeyDown}
    >
      <header className="lp-head">
        <span className="lp-icon" aria-hidden="true">
          {typeof icon === 'string' ? <Icon name={icon} /> : icon}
        </span>
        <h2 id={titleId}>
          {title}
          {count !== undefined && <span className="lp-count">{count}</span>}
        </h2>
        {search && (
          <div className="tk-search">
            <SearchGlyph />
            <input
              className="tk-field"
              type="search"
              autoFocus={!search.disabled && !search.noFocus}
              disabled={search.disabled}
              spellCheck={false}
              aria-label={search.label}
              placeholder={t('templates.rechercher')}
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && search.onSubmit?.(event.metaKey || event.ctrlKey)}
            />
          </div>
        )}
        {action && <span className="lp-action">{action}</span>}
      </header>
      {filters && (
        <div className="lp-filters" role={filtersRole ?? 'group'} aria-label={filtersLabel} onKeyDown={filtersRole === 'radiogroup' ? radioGroupKeys : undefined}>
          {filters}
        </div>
      )}
      <div className="lp-body">
        {state === 'loading' && (
          <>
            <p className="tk-status" role="status">
              {statusText ?? t('templates.chargement')}
            </p>
            <ListSkeleton />
          </>
        )}
        {state === 'error' && (
          <p className="tk-status error" role="alert">
            {statusText}{' '}
            {onRetry && (
              <button type="button" className="tk-btn small" onClick={onRetry}>
                {t('templates.reessayer')}
              </button>
            )}
          </p>
        )}
        {state !== 'loading' && children}
      </div>
      {undo && <UndoNotice undo={undo} />}
      <footer className="lp-foot">
        {footStart}
        <span className="lp-spacer" />
        {footOption}
        <Button variant="secondary" onClick={onDone}>
          {doneLabel ?? t('templates.fermer')}
        </Button>
        {primary}
      </footer>
    </div>
  )
}

/** Rows grouped under a small title ("Aujourd’hui", "Hier"); a group without a title is the plain list. */
export function ListGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="lp-group">
      {title && <h3>{title}</h3>}
      <ul className="lp-list">{children}</ul>
    </section>
  )
}

export interface ListRowProps {
  /** What stands at the left: a favicon, a file glyph, a letter. It is decorative. */
  icon?: ReactNode
  title: ReactNode
  /** The line under the title: address · date. */
  subtitle?: ReactNode
  /** What stands at the right, always visible: a size, an hour, a status. */
  meta?: ReactNode
  /** The actions of the row, shown on hover and on focus (and always where there is no hover). Each is a 28 px button with a name. */
  actions?: ReactNode
  /** The row opens something: it is then a button. Without it the row is plain text. */
  onOpen?: () => void
  /** The full text of the row for the tooltip, when the title is cut. */
  hint?: string
  pinned?: boolean
}

export function ListRow({ icon, title, subtitle, meta, actions, onOpen, hint, pinned }: ListRowProps) {
  const content = (
    <>
      {icon !== undefined && (
        <span className="lp-ico" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="lp-text">
        <span className="lp-title">{title}</span>
        {subtitle !== undefined && <span className="lp-sub">{subtitle}</span>}
      </span>
    </>
  )
  return (
    <li className={`lp-row${pinned ? ' pinned' : ''}`}>
      {onOpen ? (
        <button type="button" className="lp-main" title={hint} onClick={onOpen}>
          {content}
        </button>
      ) : (
        <div className="lp-main" title={hint}>
          {content}
        </div>
      )}
      {meta !== undefined && <span className="lp-meta">{meta}</span>}
      {actions && <span className="lp-actions">{actions}</span>}
    </li>
  )
}

/** The state of a list with nothing in it: what it is for, and what to do. Not a blank. */
export function ListEmpty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="tk-empty">
      <span className="tk-empty-ico" aria-hidden="true">
        {icon}
      </span>
      <b>{title}</b>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  )
}

/** Three rows of grey bars while the list is read: still, with the sentence above to say what is going on. */
export function ListSkeleton() {
  return (
    <ul className="lp-list lp-skeleton" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <li key={index} className="lp-row">
          <span className="lp-main">
            <span className="lp-ico" />
            <span className="lp-text">
              <span className="lp-line" style={{ width: `${70 - index * 12}%` }} />
              <span className="lp-line" style={{ width: `${40 + index * 5}%` }} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}
