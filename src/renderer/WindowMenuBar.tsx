// The menu bar drawn in the window (Linux, refonte T16): the titles of the twelve menus above the page, beside the sidebar. A click opens that menu
// under its title, drawn by Lucium in the main process, with the entries and the shortcuts of the installed menu.

import type { KeyboardEvent, MouseEvent } from 'react'
import { APP_MENU_TITLES } from '@shared/app-menu-bar'
import { t } from '@shared/i18n'
import { api } from './api'
import './window-menu-bar.css'

/** Whether the element that has the keyboard takes text: « Copier » and « Coller » then act on it, not on the page. */
export const takesText = (element: { tagName?: string; isContentEditable?: boolean } | null): boolean =>
  element !== null && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.isContentEditable === true)

/** The title the arrow keys go to from `index`, round the bar; null for any other key. */
export const menuBarMove = (key: string, index: number, count: number): number | null =>
  key === 'ArrowRight' ? (index + 1) % count : key === 'ArrowLeft' ? (index + count - 1) % count : null

export function WindowMenuBar() {
  const open = (menu: number) => (event: MouseEvent<HTMLButtonElement>) => {
    const { left, bottom } = event.currentTarget.getBoundingClientRect()
    api().showAppMenu({ x: left, y: bottom, menu, field: takesText(document.activeElement as HTMLElement | null) })
  }
  const move = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = menuBarMove(event.key, index, APP_MENU_TITLES.length)
    if (next === null) return
    event.preventDefault()
    ;(event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus()
  }
  return (
    <div className="window-menu-bar" role="menubar" aria-label={t('toolbar.barre-des-menus')}>
      {APP_MENU_TITLES.map((title, index) => (
        // The press is not let take the keyboard: the field or the page that has it keeps it until the menu opens.
        <button key={title} type="button" role="menuitem" aria-haspopup="menu" tabIndex={index === 0 ? 0 : -1} onMouseDown={(event) => event.preventDefault()} onClick={open(index)} onKeyDown={move(index)}>
          {t(title)}
        </button>
      ))}
    </div>
  )
}
