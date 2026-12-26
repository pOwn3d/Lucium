// The popover of the « Extensions » button of the toolbar (and of the » button that takes the icons that do not fit): one card hung from the button, a row for each
// extension of the profile on screen. A click on the row opens the popup of the extension; the pin at its right pins the icon to the toolbar or takes it out
// (`unpinnedExtensions`, the setting the old menu wrote too); « Gérer les extensions… » stands in the foot. The rows come from `extensionRows`.
// Keys: Up and Down (Home, End) go from row to row and on to the foot, Right and Left go between a row and its pin, Return opens, Space or Return on the
// pin switches it, Escape closes (the host closes it on a click outside).

import { useRef, useState, type KeyboardEvent } from 'react'
import { t } from '@shared/i18n'
import { extensionInitial, extensionRows, pinPatch, type ExtensionRow } from '@shared/extensions-popover'
import { STORE_URL } from '@shared/web-store'
import { activeTab } from '@shared/sidebar'
import { hostOf } from '@shared/url'
import type { PlusAnchor } from '@shared/plus-menu'
import { api, useSnapshot } from './api'
import { Button } from './ui/controls'
import { Icon } from './ui/Icon'
import { Popover } from './ui/surfaces'
import './extensions-popover.css'

/** The icon of the extension; the initial in its place when it has none or it does not load (a letter, never a broken picture). */
function RowIcon({ row }: { row: ExtensionRow }) {
  const [failed, setFailed] = useState(false)
  if (!row.iconUrl || failed) {
    return (
      <span className="xm-icon xm-letter" aria-hidden="true">
        {extensionInitial(row.name)}
      </span>
    )
  }
  return <img className="xm-icon" alt="" src={row.iconUrl} onError={() => setFailed(true)} />
}

export function ExtensionsPopover({ anchor }: { anchor: PlusAnchor }) {
  const snapshot = useSnapshot()
  const act = api()
  const mains = useRef<Array<HTMLButtonElement | null>>([])
  const pins = useRef<Array<HTMLButtonElement | null>>([])
  const manage = useRef<HTMLButtonElement>(null)
  // The row the Tab key stops at (a list is one stop, like a menu); the arrows move it. It is kept by id: a pin moves its row, and the stop goes with it.
  const [stopId, setStopId] = useState<string | null>(null)
  // The popover puts the focus on its first control by itself: its ring shows from the first key pressed, not on a popover opened with the pointer (mockup T07).
  const [keyed, setKeyed] = useState(false)
  if (!snapshot) return null

  const { state } = snapshot
  const space = state.spaces.find((candidate) => candidate.id === state.activeSpaceId)
  const profileId = space?.profileId ?? 'default'
  const unpinned = state.settings.unpinnedExtensions
  const url = activeTab(state)?.url
  const rows = extensionRows(snapshot.extensions, profileId, unpinned, url)
  const site = url && /^https?:\/\//i.test(url) ? hostOf(url) : ''
  // With « Menu des icônes d'extensions » off the bar shows every icon: a pin would change nothing, so it is not offered (as the menu of the icon's right click).
  const canPin = state.settings.extensionOverflow
  const current = Math.max(0, rows.findIndex((row) => row.id === stopId))

  const leave = (): void => act.closeOverlay()
  const goManage = (): void => {
    act.closeOverlay()
    act.openOverlay({ panel: 'settings', pane: 'tools', anchor: 'extensions' })
  }
  const focusRow = (index: number, onPin: boolean): void => {
    const row = rows[index]
    if (row) setStopId(row.id)
    const target = onPin && canPin ? pins.current[index] : mains.current[index]
    target?.focus()
  }

  const onListKey = (event: KeyboardEvent<HTMLUListElement>): void => {
    const target = event.target as HTMLElement
    const index = Number(target.closest<HTMLElement>('[data-row]')?.dataset['row'])
    if (!Number.isInteger(index)) return
    const onPin = target.classList.contains('xm-pin')
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      // The foot is the last stop of the column: Down from the last row and End go there; the list does not wrap.
      if (event.key === 'End' || (event.key === 'ArrowDown' && index === rows.length - 1)) manage.current?.focus()
      else if (event.key === 'Home') focusRow(0, onPin)
      else if (event.key === 'ArrowDown') focusRow(index + 1, onPin)
      else if (index > 0) focusRow(index - 1, onPin)
    } else if (event.key === 'ArrowRight' && !target.classList.contains('xm-more')) {
      event.preventDefault()
      // Right goes along the row: the name, its pin when there is one, then « ⋯ ».
      const next = !onPin && canPin ? pins.current[index] : target.closest('[data-row]')?.querySelector<HTMLButtonElement>('.xm-more')
      next?.focus()
    } else if (event.key === 'ArrowLeft' && target.classList.contains('xm-more') && canPin) {
      event.preventDefault()
      pins.current[index]?.focus()
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      mains.current[index]?.focus()
    }
  }
  const onFootKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'ArrowUp' && rows.length > 0) {
      event.preventDefault()
      focusRow(rows.length - 1, false)
    }
  }

  const open = (row: ExtensionRow): void => {
    // A switched-off extension has no popup to open; the main process closes this layer itself for the others, so that the popup opens on the page.
    if (row.enabled) act.activateExtension(row.id)
  }
  // « Ajoutez-en depuis le Chrome Web Store »: the store's own page in a tab, by the way every page is opened (`tab/open`). Nothing is fetched here.
  const openStore = (): void => {
    act.closeOverlay()
    void act.dispatch({ type: 'tab/open', url: STORE_URL })
  }
  const details = (row: ExtensionRow): void => {
    act.closeOverlay()
    act.openOverlay({ panel: 'extensions', target: { view: 'detail', extensionId: row.id, profileId } })
  }
  const pin = (row: ExtensionRow): void => void act.dispatch({ type: 'settings/update', patch: pinPatch(unpinned, row) })

  return (
    <Popover
      anchor={anchor}
      side="bottom"
      align="end"
      title={
        site ? (
          <>
            {t('toolbar.extensions')}
            <span className="xm-site">{site}</span>
          </>
        ) : (
          t('toolbar.extensions')
        )
      }
      className={keyed ? 'xm' : 'xm quiet'}
      onClose={leave}
      foot={
        <div className="xm-foot" onKeyDownCapture={() => setKeyed(true)} onKeyDown={onFootKey}>
          <button ref={manage} type="button" className="xm-manage" data-action="extensions-manage" onClick={goManage}>
            <Icon name="settings" />
            <span>{t('menu.gerer-les-extensions')}</span>
          </button>
        </div>
      }
    >
      {rows.length === 0 ? (
        <div className="xm-empty" onKeyDownCapture={() => setKeyed(true)}>
          <span className="xm-tile" aria-hidden="true">
            <Icon name="puzzle" size={20} />
          </span>
          <h3>{t('extmenu.empty-title')}</h3>
          <p>{t('extmenu.empty-text')}</p>
          <Button variant="secondary" dataAction="extensions-store" onClick={openStore}>
            {t('extension-settings.ouvrir-le-chrome-web-store')}
          </Button>
        </div>
      ) : (
        <ul className="xm-list" aria-label={t('toolbar.extensions')} onKeyDownCapture={() => setKeyed(true)} onKeyDown={onListKey}>
          {rows.map((row, index) => {
            const roving = index === current ? 0 : -1
            return (
              <li key={row.id} className={row.enabled ? 'xm-row' : 'xm-row off'} data-row={index} data-extension={row.id} data-pinned={row.pinned ? 'true' : 'false'}>
                <button
                  ref={(node) => {
                    mains.current[index] = node
                  }}
                  type="button"
                  className="xm-main"
                  tabIndex={roving}
                  aria-disabled={row.enabled ? undefined : true}
                  aria-label={row.enabled ? (row.access ? t(row.access === 'site' ? 'extmenu.nom-active' : 'extmenu.nom-au-clic', { name: row.name }) : row.name) : t('extmenu.off-named', { name: row.name })}
                  title={row.enabled ? undefined : t('extmenu.off-named', { name: row.name })}
                  onFocus={() => setStopId(row.id)}
                  onClick={() => open(row)}
                >
                  <RowIcon row={row} />
                  <span className="xm-text">
                    <span className="xm-name">{row.name}</span>
                    {row.access && <span className="xm-access">{row.access === 'site' ? t('extmenu.active-sur-ce-site') : t('extmenu.au-clic-seulement')}</span>}
                  </span>
                </button>
                {canPin && (
                  <button
                    ref={(node) => {
                      pins.current[index] = node
                    }}
                    type="button"
                    className="xm-pin"
                    tabIndex={roving}
                    aria-pressed={row.pinned}
                    aria-label={t('extmenu.pin-named', { name: row.name })}
                    title={t('extmenu.pin-named', { name: row.name })}
                    onFocus={() => setStopId(row.id)}
                    onClick={() => pin(row)}
                  >
                    <Icon name="pin" />
                  </button>
                )}
                <button type="button" className="xm-more" tabIndex={roving} aria-label={t('extmenu.details-named', { name: row.name })} title={t('extmenu.details-named', { name: row.name })} onFocus={() => setStopId(row.id)} onClick={() => details(row)}>
                  <Icon name="more" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Popover>
  )
}
