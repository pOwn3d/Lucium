// The card of a closed folder (mockups I01 and I02): its name and the number of its tabs, a search, and the tabs (title, then host), sub-folders as headings.
// A click shows the tab without opening the folder. Drawn in the view of the card (tab-card.tsx), which says the size, the pointer and Escape to the main process.

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyEvent } from 'react'
import { filterFolderCardRows, highlightParts, tabRows, type FolderCardRow } from '@shared/folder-hover-card'
import { t, tp } from '@shared/i18n'
import { Icon } from './ui/Icon'
import { Favicon } from './SidebarRows'

interface Props {
  name: string
  rows: readonly FolderCardRow[]
  /** The keyboard was given to the card: the first tab takes the focus. */
  keyboard?: boolean
  onPick: (tabId: string) => void
  onEscape: () => void
  onPointer: (inside: boolean) => void
}

/** A text with the runs that hold the search tinted: the tint is the background, and the text stays readable without it. */
function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : part.text))}
    </>
  )
}

export function FolderHoverCard({ name, rows, keyboard = false, onPick, onEscape, onPointer }: Props) {
  const [query, setQuery] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()
  const total = tabRows(rows).length
  const shown = useMemo(() => filterFolderCardRows(rows, query), [rows, query])
  const found = tabRows(shown).length
  const searching = query.trim() !== ''

  const buttons = (): HTMLButtonElement[] => [...(root.current?.querySelectorAll<HTMLButtonElement>('.folder-card-row') ?? [])]
  // Asked for by the keyboard: the first tab takes the focus (the search when there is none).
  useEffect(() => {
    if (keyboard) (buttons()[0] ?? input.current)?.focus()
  }, [keyboard])

  const onKeyDown = (event: ReactKeyEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      return onEscape()
    }
    const list = buttons()
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    const onInput = document.activeElement === input.current
    if (event.key === 'ArrowDown' && (at >= 0 || onInput)) {
      event.preventDefault()
      list[Math.min(at + 1, list.length - 1)]?.focus()
    } else if (event.key === 'ArrowUp' && at >= 0) {
      event.preventDefault()
      if (at === 0) input.current?.focus()
      else list[at - 1]?.focus()
    } else if (at >= 0 && event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      // A letter typed on a tab goes to the search (mockup I01, note 6): focus first, the key then lands in the field.
      input.current?.focus()
    }
  }

  const count = total === 0 ? t('folder-card.empty-count') : searching ? t('folder-card.filtered', { shown: found, total }) : tp('folder-card.count', total)
  return (
    <div ref={root} className="folder-card" role="group" aria-label={t('folder-card.list', { name })} onMouseEnter={() => onPointer(true)} onMouseLeave={() => onPointer(false)} onKeyDown={onKeyDown}>
      <div className="folder-card-head">
        <span className="folder-card-name">{name}</span>
        <span className="folder-card-count">{count}</span>
      </div>
      {total > 0 || !searching ? (
        <div className="folder-card-search">
          <Icon name="search" />
          <input ref={input} type="search" value={query} placeholder={t('folder-card.search')} aria-label={t('folder-card.search')} aria-controls={listId} onChange={(e) => setQuery(e.target.value)} spellCheck={false} autoComplete="off" />
        </div>
      ) : null}
      <div id={listId} className="folder-card-list">
        {total === 0 && <p className="folder-card-message">{t('folder-card.empty')}</p>}
        {total > 0 && found === 0 && (
          <p className="folder-card-message" role="status">
            {t('folder-card.no-result', { query: query.trim() })}
            <span>{t('folder-card.no-result-help')}</span>
          </p>
        )}
        {shown.map((row) =>
          row.kind === 'folder' ? (
            <div key={`f:${row.id}`} className="folder-card-heading">
              <Icon name="folder" />
              <span>{row.name}</span>
            </div>
          ) : (
            <button key={row.id} type="button" className="folder-card-row" title={row.title} onClick={() => onPick(row.id)}>
              <span className="folder-card-icon">
                <Favicon tab={{ faviconUrl: row.faviconUrl, url: row.url, title: row.title }} />
              </span>
              <span className="folder-card-text">
                <span className="folder-card-title">
                  <Marked text={row.title} query={query} />
                </span>
                <span className="folder-card-host">
                  <Marked text={row.host} query={query} />
                </span>
              </span>
            </button>
          )
        )}
      </div>
      {found > 0 && (
        <div className="folder-card-foot" aria-hidden="true">
          <span>{t('folder-card.hint-browse')}</span>
          <span>{t('folder-card.hint-open')}</span>
          <span>{t('folder-card.hint-close')}</span>
        </div>
      )}
    </div>
  )
}
