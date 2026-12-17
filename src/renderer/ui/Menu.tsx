// The menu of the new interface (design handoff § 4.5): how it looks and how the keyboard moves in it. The menu of a page is drawn with it in a view of
// its own over the window (../DrawnMenuSurface.tsx, shell/drawn-menu.ts); what it holds is built by the engine (shared/page-menu.ts).

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { menuEntryByLetter, nextMenuEntry } from '@shared/ui-logic'
import { MENU_MARGIN, placeSubmenu, splitShortcut, type Box } from '@shared/page-menu'
import { Icon } from './Icon'
import './ui.css'

export interface MenuEntry {
  id: string
  /** `title`: a line of text that names the entries below it; `foot`: one at the foot of the menu. Neither takes focus nor can be chosen. */
  type?: 'item' | 'checkbox' | 'radio' | 'separator' | 'title' | 'foot'
  label?: string
  /** A line under the label: what the action does, or why it is greyed out. A menu with one is drawn as a list of actions (icon, label, help, keys). */
  help?: string
  icon?: string
  /** A picture of its own instead of an icon of the family: the 16 px icon of the extension an entry comes from (SPEC § 18.8). */
  iconUrl?: string
  /** Shown on the right. */
  shortcut?: string
  checked?: boolean
  disabled?: boolean
  danger?: boolean
  submenu?: readonly MenuEntry[]
}

const focusFirst = (menu: Element | null | undefined): void => menu?.querySelector<HTMLElement>(':scope > [data-entry]:not([aria-disabled="true"])')?.focus()

/** How far a submenu of actions (with help lines) sits over the edge of its menu, so that it reads as coming out of it. */
const ACTIONS_OVERLAP = 4

/** A submenu opens after the pointer has rested on its entry this long. */
export const SUBMENU_DELAY_MS = 150

export interface MenuProps {
  entries: readonly MenuEntry[]
  /** The name of the menu, for screen readers. */
  label: string
  onChoose: (id: string) => void
  onClose: () => void
  /** A submenu: the left arrow closes it. */
  nested?: boolean
  /** False for a submenu the pointer opened: the focus stays on the entry under it. */
  takeFocus?: boolean
  /** A submenu: the menu and the entry it opens from, on screen: it is placed beside them (placeSubmenu). */
  anchor?: { parent: Box; row: Box }
  /** The entry of the menu it opens from: names the submenu, so that its menu finds it. */
  owner?: string
  /** A submenu: the pointer came into it. */
  onPointerEnter?: () => void
}

export function Menu({ entries, label, onChoose, onClose, nested, takeFocus = true, anchor, owner, onPointerEnter }: MenuProps) {
  const root = useRef<HTMLDivElement>(null)
  const uid = useId()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [open, setOpen] = useState<{ id: string; byKey: boolean } | null>(null)
  const [placed, setPlaced] = useState<CSSProperties | null>(null)
  // A menu that opens under the pointer shows no entry chosen until the pointer or a key has touched it (the first entry has the focus all the same, for the
  // keyboard and for screen readers); a submenu opens after one of them.
  const [touched, setTouched] = useState(Boolean(nested))
  const reachable = entries.map((entry) => entry.type !== 'separator' && entry.type !== 'title' && entry.type !== 'foot' && !entry.disabled)
  const labels = entries.map((entry) => entry.label)
  // A group where one entry has an icon or can be checked keeps the column for every entry.
  const column = entries.some((entry) => entry.icon || entry.iconUrl || entry.type === 'checkbox' || entry.type === 'radio')
  // The picture of an extension is drawn larger than an icon of the family, on a taller line.
  const pictures = entries.some((entry) => entry.iconUrl)
  // Actions with a line of help: the menu of the capture (design K01).
  const actions = entries.some((entry) => entry.help)

  const rows = (): HTMLElement[] => Array.from(root.current?.querySelectorAll<HTMLElement>(':scope > [data-entry]') ?? [])
  const focusEntry = (index: number): void => rows().find((row) => row.dataset.entry === entries[index]?.id)?.focus()

  // A submenu is set beside the entry it opens from, measured before the first paint: it never shows where it does not fit.
  useLayoutEffect(() => {
    const element = root.current
    if (!nested || !anchor || !element) return
    const { x, y, maxHeight } = placeSubmenu(anchor.parent, anchor.row, { width: element.offsetWidth, height: element.scrollHeight }, { width: window.innerWidth, height: window.innerHeight }, MENU_MARGIN, actions ? ACTIONS_OVERLAP : 0)
    setPlaced({ left: x, top: y, maxHeight })
  }, [nested, anchor, actions])

  // The submenus are drawn next to their menu, not in it (siblings, out of the flow): a menu that scrolls would cut them, and in its flow they would fall
  // under its last entry.
  const host = (): HTMLElement | null => root.current?.parentElement ?? null
  const submenuOf = (id: string): Element | undefined => Array.from(host()?.children ?? []).find((child) => (child as HTMLElement).dataset.submenuOf === id)

  const focusOnOpen = useRef(takeFocus)
  useEffect(() => {
    // The first entry takes the focus on opening; the focus goes back where it was when the menu leaves with it.
    const menu = root.current
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (focusOnOpen.current) focusFirst(menu)
    return () => {
      clearTimeout(timer.current)
      // The pointer may have moved the focus to another entry meanwhile: it is not taken back from there.
      const active = document.activeElement
      if (before?.isConnected && (active === null || active === document.body || menu?.contains(active))) before.focus()
    }
  }, [])

  // A submenu the pointer already opened is on screen without the focus: the keys move it in.
  const openByKey = (id: string): void => {
    if (open?.id === id) focusFirst(submenuOf(id))
    else setOpen({ id, byKey: true })
  }

  const activate = (entry: MenuEntry): void => {
    if (entry.disabled) return
    if (entry.submenu) openByKey(entry.id)
    else onChoose(entry.id)
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    // A submenu answers its own keys: they must not move the menu under it.
    event.stopPropagation()
    setTouched(true)
    const current = entries.findIndex((entry) => entry.id === (event.target as HTMLElement).dataset.entry)
    const entry = entries[current]
    if (event.key === 'Escape' || (nested && event.key === 'ArrowLeft')) onClose()
    else if (event.key === 'ArrowRight' && entry?.submenu && !entry.disabled) openByKey(entry.id)
    else if (event.key === 'Enter' || event.key === ' ') {
      if (entry) activate(entry)
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) focusEntry(nextMenuEntry(current, reachable, event.key))
    else {
      // A letter goes to the next entry that starts with it (MENUS.md, rule 9); a shortcut with a modifier is not a letter.
      const byLetter = event.metaKey || event.ctrlKey || event.altKey ? -1 : menuEntryByLetter(current, labels, reachable, event.key)
      if (byLetter < 0) return
      focusEntry(byLetter)
    }
    event.preventDefault()
  }

  const submenus = entries.map((entry) => {
    const row = rows().find((r) => r.dataset.entry === entry.id)
    if (!entry.submenu || open?.id !== entry.id || !row || !root.current) return null
    const rect = (box: DOMRect): Box => ({ left: box.left, top: box.top, right: box.right, bottom: box.bottom })
    return (
      <Menu
        key={`sub-${entry.id}`}
        nested
        owner={entry.id}
        anchor={{ parent: rect(root.current.getBoundingClientRect()), row: rect(row.getBoundingClientRect()) }}
        takeFocus={open.byKey}
        entries={entry.submenu}
        label={entry.label ?? ''}
        onChoose={onChoose}
        onClose={() => setOpen(null)}
        // The way into a submenu crosses other entries: reaching it drops what they had started.
        onPointerEnter={() => clearTimeout(timer.current)}
      />
    )
  })

  return (
    <>
      <div ref={root} className={`lu lu-menu${nested ? ' nested' : ''}${pictures ? ' pictures' : ''}${actions ? ' actions' : ''}`}
        data-quiet={touched ? undefined : ''}
        style={nested ? (placed ?? { visibility: 'hidden' }) : undefined}
        data-submenu-of={owner}
        role="menu"
        aria-label={label}
        onKeyDown={onKeyDown}
        onPointerEnter={onPointerEnter}
        // A menu that scrolls leaves its submenu where it was: it closes.
        onScroll={() => open && setOpen(null)}
      >
        {entries.map((entry) => {
          if (entry.type === 'separator') return <div key={entry.id} className="lu-menu-sep" role="separator" />
          if (entry.type === 'title') return <div key={entry.id} className="lu-menu-title" role="presentation">{entry.label}</div>
          if (entry.type === 'foot') return <div key={entry.id} className="lu-menu-foot" role="presentation">{entry.label}</div>
          const checkable = entry.type === 'checkbox' || entry.type === 'radio'
          return (
            <div
              key={entry.id}
              data-entry={entry.id}
              className={entry.danger ? 'lu-menu-row danger' : checkable && entry.iconUrl && !entry.checked ? 'lu-menu-row off' : entry.help ? 'lu-menu-row action' : 'lu-menu-row'}
              aria-describedby={entry.help ? `${uid}-${entry.id}` : undefined}
              role={checkable ? `menuitem${entry.type}` : 'menuitem'}
              aria-checked={checkable ? Boolean(entry.checked) : undefined}
              aria-disabled={entry.disabled || undefined}
              aria-haspopup={entry.submenu ? 'menu' : undefined}
              aria-expanded={entry.submenu ? open?.id === entry.id : undefined}
              tabIndex={-1}
              onClick={() => activate(entry)}
              onPointerEnter={(event) => {
                clearTimeout(timer.current)
                setTouched(true)
                if (entry.disabled) return
                event.currentTarget.focus()
                timer.current = setTimeout(() => setOpen(entry.submenu ? { id: entry.id, byKey: false } : null), SUBMENU_DELAY_MS)
              }}
            >
              {entry.help ? (
                <>
                  <span className="lu-menu-badge">{entry.icon && <Icon name={entry.icon} />}</span>
                  <span className="lu-menu-text">
                    <span className="lu-menu-label">{entry.label}</span>
                    <span className="lu-menu-help" id={`${uid}-${entry.id}`}>{entry.help}</span>
                  </span>
                  {entry.shortcut && (
                    <span className="lu-menu-keys" role="img" aria-label={entry.shortcut}>
                      {splitShortcut(entry.shortcut).map((key, index) => <span key={index} className="lu-menu-key" aria-hidden="true">{key}</span>)}
                    </span>
                  )}
                </>
              ) : (
                <>
                  {column && <span className="lu-menu-mark">{checkable && !entry.iconUrl ? entry.checked && <Icon name="check" /> : entry.iconUrl ? <img className="lu-menu-img" src={entry.iconUrl} alt="" width={16} height={16} /> : entry.icon && <Icon name={entry.icon} />}</span>}
                  <span className="lu-menu-label">{entry.label}</span>
                  {/* An entry that has a picture of its own keeps its check at the right, and a picture dimmed while it is off (the extension pinned to the bar or not). */}
                  {checkable && entry.iconUrl && <span className="lu-menu-tick">{entry.checked && <Icon name="check" />}</span>}
                  {entry.shortcut && <span className="lu-menu-shortcut">{entry.shortcut}</span>}
                  {entry.submenu && <Icon name="chevron-right" />}
                </>
              )}
            </div>
          )
        })}
      </div>
      {submenus}
    </>
  )
}
