// The buttons of the extensions in the header of a mini window or of a web application (Settings › Extensions says which): the pinned icons, two at most,
// then the button that lists them all. The icons are the library's <browser-action-list>, so badges, popups and the hand-over of the page are its own.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { LITTLE_HEADER_HEIGHT, type LittleState } from '@shared/ipc'
import { extensionInitial } from '@shared/extensions-popover'
import { t } from '@shared/i18n'
import { api } from './api'
import { Icon } from './ui/Icon'
import { Popover } from './ui/surfaces'

export function PlaceExtensions({ id, shown }: { id: string; shown: LittleState['extensions'] }): ReactNode {
  const list = useRef<HTMLElement>(null)
  const pinned = shown?.pinned.join(',') ?? ''
  useLayoutEffect(() => {
    const shadow = list.current?.shadowRoot
    if (!shadow) return
    const keep = new Set(pinned.split(','))
    // Only the pinned ones are drawn; the others keep their element, which is what the menu clicks.
    const apply = () => {
      for (const node of Array.from(shadow.querySelectorAll<HTMLElement>('.action'))) node.hidden = !keep.has(node.id)
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(shadow, { childList: true })
    return () => observer.disconnect()
  }, [pinned, shown?.partition, shown?.tab])
  if (!shown) return null
  return (
    <div className="pe">
      <browser-action-list key={`${shown.partition}:${shown.tab}`} ref={list} partition={shown.partition} tab={String(shown.tab)} alignment="bottom left" />
      <button className="la-sq" data-ext-anchor="" title={t('toolbar.extensions')} aria-label={t('toolbar.extensions')} aria-haspopup="menu" onClick={() => api().littleAction(id, 'extensions-menu')}>
        <Icon name="puzzle" />
      </button>
    </div>
  )
}

/** The popover of the puzzle button: each offered extension with its icon and whether it can act on the site shown. A view of its own, like the picker. */
export function ExtensionsOfWindow({ id = new URLSearchParams(location.search).get('id') ?? '' }: { id?: string }) {
  const [rows, setRows] = useState<NonNullable<LittleState['extensionMenu']>>([])
  const act = api()
  useEffect(() => {
    const off = api().onLittleState((state) => state.extensionMenu && setRows(state.extensionMenu))
    api().littleAction(id, 'extensions-ready')
    return off
  }, [id])
  const close = () => act.littleAction(id, 'extensions-close')
  // Under the puzzle button, at the right end of the header: the view covers the window, the button is in another document.
  const anchor = { x: window.innerWidth - 36, y: LITTLE_HEADER_HEIGHT - 4, width: 28, height: 0 }
  return (
    <Popover anchor={anchor} align="end" className="xp" title={t('toolbar.extensions')} onClose={close}>
      <ul className="xp-list">
        {rows.map((row, i) => (
          <li key={row.id}>
            <button autoFocus={i === 0} onClick={() => act.littleAction(id, `extension-open:${row.id}`)}>
              {row.iconUrl ? <img className="xp-icon" src={row.iconUrl} alt="" /> : <span className="xp-icon" aria-hidden="true">{extensionInitial(row.name)}</span>}
              <span className="xp-name">{row.name}</span>
              <span className="xp-status">{row.active ? t('extplaces.active') : t('extplaces.inactive')}</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="xp-manage" onClick={() => act.littleAction(id, 'extensions-manage')}>
        {t('menu.gerer-les-extensions')}
      </button>
    </Popover>
  )
}
