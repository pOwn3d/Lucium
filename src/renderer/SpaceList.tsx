import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { effectiveAccelerator, formatAccelerator } from '@shared/keybindings'
import { platformOf } from '@shared/platform'
import type { PlusAnchor } from '@shared/plus-menu'
import { isListedTab } from '@shared/model'
import { spaceMenuEnabled, spaceMenuRefusal, spaceMenuRun, spaceMenuShortcut, SPACE_MENU_ENTRIES, stepSpaceMenu, type SpaceMenuEntryId } from '@shared/space-menu'
import { spaceListPlacement } from '@shared/space-bar'
import { themeHue } from '@shared/theme'
import { spaceIconKind } from '@shared/space-icon'
import { t } from '@shared/i18n'
import { api, useSnapshot } from './api'
import { Icon } from './ui/Icon'
import { SpaceMark } from './SpaceMark'
import './space-image.css'
import './space-menu.css'

/** The narrowest the card is drawn (a longer name widens it). It keeps the look of the menu of a space (space-menu.css). */
const LIST_WIDTH = 236

/**
 * The list of the spaces (SPEC § 5.5), hung from the name of the space in the foot of the sidebar, from its counter or from its tile in the icons-only bar:
 * the icon of each space (emoji, letters or picture) and its name, then a dot of its colour (a space with no icon keeps the dot alone, before its name), its shortcut, a check on the one on screen; then « Nouvel espace… »,
 * a rule, and the actions of the space on screen (SPEC § 20.2: « Personnaliser l’espace… » (the name is edited there), « Nouveau dossier », « Vider les onglets du jour »,
 * « Gérer les espaces… »). It is the one door to the space, as the header above the tabs is hidden by default. It opens
 * above its button, towards the page. The arrows, Home and End move between the rows, Return takes one, Escape closes it (the host closes it on a click outside).
 */
export function SpaceList({ anchor }: { anchor: PlusAnchor }) {
  const snapshot = useSnapshot()
  const act = api()
  const rows = useRef<Array<HTMLButtonElement | null>>([])
  const card = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(LIST_WIDTH)
  const state = snapshot?.state
  const platform = platformOf(snapshot?.platform)
  const current = state ? Math.max(0, state.spaces.findIndex((s) => s.id === state.activeSpaceId)) : 0
  const drawn = state !== undefined
  const space = state?.spaces[current]
  const entries = SPACE_MENU_ENTRIES().filter((entry) => entry.id !== 'header')
  const todayCount = state && space ? state.tabs.filter((tab) => tab.spaceId === space.id && isListedTab(tab) && !tab.pinned).length : 0
  const context = { todayCount, locked: space !== undefined && snapshot?.lock?.lockedSpaces.includes(space.id) === true }

  useEffect(() => {
    if (!drawn) return
    rows.current[current]?.focus({ preventScroll: true })
    if (card.current) setWidth(Math.max(LIST_WIDTH, card.current.offsetWidth))
    // Opened once the state is there; the rows do not change under the pointer.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [drawn])

  if (!state) return null
  const spaces = state.spaces
  // The rows: the spaces, « Nouvel espace… », then the actions of the space on screen (the ones the lock or an empty Today greys out stay in place).
  const enabled = [...spaces.map(() => true), true, ...entries.map((entry) => spaceMenuEnabled(entry.id, context))]

  const run = (action: () => void) => {
    act.closeOverlay()
    action()
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      return act.closeOverlay()
    }
    if (e.key === 'Tab') return act.closeOverlay()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const from = rows.current.findIndex((row) => row === document.activeElement)
      const next = stepSpaceMenu(enabled, from, e.key)
      if (next >= 0) rows.current[next]?.focus()
    }
  }

  const place = spaceListPlacement(anchor, { width: window.innerWidth, height: window.innerHeight }, width)
  const style = { left: place.left, bottom: place.bottom, top: 'auto' } as CSSProperties
  const runEntry = (id: SpaceMenuEntryId) => {
    if (!space) return
    const outcome = spaceMenuRun(id, space.id)
    if (outcome.kind === 'overlay') return act.openOverlay(outcome.request)
    act.closeOverlay()
    void act.dispatch(outcome.action)
  }
  const bind = (index: number) => (node: HTMLButtonElement | null) => {
    rows.current[index] = node
  }
  return (
    <div ref={card} className="space-menu space-list" role="menu" aria-label={t('menu.espaces')} style={style} onKeyDown={onKeyDown}>
      {spaces.map((space, n) => {
        const shortcut = n < 9 ? effectiveAccelerator(`space${n + 1}`, state.settings.keyBindings, platform) : undefined
        const active = space.id === state.activeSpaceId
        const hasIcon = space.emoji.trim() !== '' || spaceIconKind(space) !== 'emoji'
        const dot = <span className="sl-dot tk-hue" style={{ '--hue': String(themeHue(space.theme)) } as CSSProperties} aria-hidden="true" />
        return (
          <button key={space.id} ref={bind(n)} type="button" role="menuitemradio" aria-checked={active} className="sm-row" data-space={space.id} onClick={() => run(() => void act.dispatch({ type: 'space/select', id: space.id }))}>
            {/* The icon of the space, 16 px at the left; the dot after the name carries its colour (`tk-hue` gives `--accent` from the hue of its theme). */}
            {hasIcon && <span className="sl-icon" aria-hidden="true"><SpaceMark space={space} className="list" /></span>}
            {!hasIcon && dot}
            <span className="sm-label">{space.name}</span>
            {hasIcon && dot}
            {shortcut && <kbd className="sm-key">{formatAccelerator(shortcut, platform)}</kbd>}
            <span className="sl-check" aria-hidden="true">{active && <Icon name="check" />}</span>
          </button>
        )
      })}
      <button ref={bind(spaces.length)} type="button" role="menuitem" className="sm-row" data-entry="new" onClick={() => run(() => act.openOverlay({ panel: 'spacecreate' }))}>
        <span className="sm-label">{t('sidebar.bottom.list-new')}</span>
      </button>
      <div className="sm-separator" role="separator" />
      {entries.map((entry, n) => {
        const index = spaces.length + 1 + n
        const shortcut = spaceMenuShortcut(entry, state.settings.keyBindings, platform)
        return (
          <button
            key={entry.id}
            ref={bind(index)}
            type="button"
            role="menuitem"
            className="sm-row"
            data-entry={entry.id}
            // Not `disabled`: a disabled button swallows the pointer, and the click would fall through to the host and close the card.
            aria-disabled={!enabled[index]}
            title={spaceMenuRefusal(entry.id, context) ?? undefined}
            onClick={() => enabled[index] && runEntry(entry.id)}
          >
            <span className="sm-label">{entry.label}</span>
            {shortcut && <kbd className="sm-key">{shortcut}</kbd>}
          </button>
        )
      })}
    </div>
  )
}
