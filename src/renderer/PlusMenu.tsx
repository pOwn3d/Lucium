import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  initialPlusSelection,
  plusEntryEnabled,
  plusGroups,
  plusEntryRefusal,
  plusMenuPlacement,
  plusMenuRoom,
  PLUS_NARROW_ROOM,
  plusShortcut,
  stepPlusSelection,
  type PlusAnchor,
  type PlusEntryId
} from '@shared/plus-menu'
import { activeTab } from '@shared/sidebar'
import { platformOf } from '@shared/platform'
import { themeHue } from '@shared/theme'
import { hostnameOf } from '@shared/url'
import { api, useSnapshot } from './api'
import { SizedIcon } from './ui/SizedIcon'
import './plus-menu.css'

/** The icon of each entry, from the family of the handoff (§ 3), drawn at 22 px as the pictograms of the card were. */
const GLYPHS: Record<PlusEntryId, string> = {
  space: 'space-new',
  folder: 'folder-plus',
  boost: 'brush',
  workview: 'work-view',
  workviews: 'columns',
  privateWindow: 'window',
  privateTab: 'mask',
  split: 'split'
}

const Glyph = ({ id }: { id: PlusEntryId }) => <SizedIcon name={GLYPHS[id]} size={22} />

/**
 * The popover of the + at the foot of the sidebar: a card that opens upwards, its right edge on the button's,
 * with a space, a folder, a Tweak or a split view to create. The last row is preselected; the pointer and the arrows move the choice,
 * Return takes it, Escape (and a click outside, handled by the host) closes the card. The chosen row has the focus, so a screen reader
 * reads it as the arrows move; the other rows are out of the tab order (one stop for the menu).
 */
export function PlusMenu({ anchor }: { anchor: PlusAnchor }) {
  const snapshot = useSnapshot()
  const act = api()
  const [picked, setPicked] = useState<number | null>(null)
  const state = snapshot?.state
  const tab = state ? activeTab(state) : undefined
  const context = { tabUrl: tab?.url ?? null, spaceLocked: state !== undefined && snapshot?.lock?.lockedSpaces.includes(state.activeSpaceId) === true, workViews: state?.settings.workViewsEnabled === true, privateTabs: state?.settings.privateTabs === true, privateWindow: snapshot?.private === true }
  const groups = plusGroups(context)
  const entries = groups.flat()
  const enabled = entries.map((entry) => plusEntryEnabled(entry.id, context))
  const selected = picked ?? initialPlusSelection(enabled)
  const rows = useRef<Array<HTMLButtonElement | null>>([])
  const drawn = state !== undefined
  useEffect(() => {
    if (drawn) rows.current[selected]?.focus({ preventScroll: true })
  }, [drawn, selected])

  const run = (id: PlusEntryId) => {
    if (!state) return
    switch (id) {
      case 'space':
        return act.openOverlay({ panel: 'spacecreate' })
      case 'folder':
        act.closeOverlay()
        return void act.dispatch({ type: 'folder/create', name: t('menu.nouveau-dossier-2'), spaceId: state.activeSpaceId })
      case 'boost':
        return act.openOverlay({ panel: 'boost', host: hostnameOf(tab?.url ?? '') })
      case 'split':
        return act.openOverlay({ panel: 'commandbar', mode: 'split', initial: '' })
      case 'workviews':
        return act.openOverlay({ panel: 'workviews' })
      case 'workview':
        return act.openOverlay({ panel: 'workview', full: true })
      case 'privateWindow':
        act.closeOverlay()
        return act.newPrivateWindow()
      case 'privateTab':
        act.closeOverlay()
        return act.newPrivateTab()
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return act.closeOverlay()
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const next = stepPlusSelection(enabled, selected, e.key === 'ArrowDown' ? 1 : -1)
        if (next >= 0) setPicked(next)
      } else if (e.key === 'Enter' && selected >= 0) {
        e.preventDefault()
        run(entries[selected]!.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!state) return null
  const space = state.spaces.find((s) => s.id === state.activeSpaceId)
  const placement = plusMenuPlacement(anchor, { height: window.innerHeight })
  // The card is almost black and takes a hint of the space's colour (#020303 on a green space).
  const style = { right: `calc(100% - ${placement.rightEdge}px)`, bottom: placement.bottom, '--hue': String(space ? themeHue(space.theme) : 220), '--plus-room': `${plusMenuRoom(placement)}px` } as CSSProperties

  let index = -1
  return (
    <div className={`plus-menu ${plusMenuRoom(placement) < PLUS_NARROW_ROOM ? 'narrow' : ''}`} role="menu" aria-label={t('sidebar.nouveau-2')} style={style}>
      {groups.map((group, g) => (
        <Fragment key={g}>
          {g > 0 && <div className="plus-separator" role="separator" />}
          {group.map((entry) => {
            const i = ++index
            const shortcut = plusShortcut(entry, state.settings.keyBindings, platformOf(snapshot?.platform))
            // A row the lock greys out says why under the pointer.
            const refusal = plusEntryRefusal(entry.id, context)
            return (
              <button
                key={entry.id}
                ref={(row) => void (rows.current[i] = row)}
                role="menuitem"
                tabIndex={selected === i ? 0 : -1}
                className={`plus-row ${selected === i ? 'selected' : ''}`}
                data-entry={entry.id}
                // Not `disabled`: a disabled button swallows the pointer, and the click would fall through to the host.
                aria-disabled={!enabled[i]}
                title={refusal ?? undefined}
                onMouseMove={() => enabled[i] && selected !== i && setPicked(i)}
                onClick={() => enabled[i] && run(entry.id)}
              >
                <span className="plus-icon">
                  <Glyph id={entry.id} />
                </span>
                <span className="plus-label">{entry.label}</span>
                {shortcut && <span className="plus-key">{shortcut}</span>}
              </button>
            )
          })}
        </Fragment>
      ))}
      <svg className="plus-arrow" width="30" height="9" viewBox="0 0 30 9" aria-hidden="true">
        <path d="M0 0C7 0 9.500 9 15 9s8-9 15-9Z" fill="currentColor" />
      </svg>
    </div>
  )
}

import { t } from '@shared/i18n'