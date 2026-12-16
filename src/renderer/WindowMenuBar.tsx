// The menu bar drawn in the window (Linux, refonte T16): the titles of the twelve menus above the page, beside the sidebar. A click opens that menu
// under its title, drawn by Lucium in the main process, with the entries and the shortcuts of the installed menu. The title stays marked while its menu
// is open. A window too narrow for the twelve titles gets « » » at the end of the row: the whole bar, its menus as submenus.

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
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
  // The menu open: the place of its title, 'all' for « » », null for none. Main answers when the menu goes.
  const [shown, setShown] = useState<number | 'all' | null>(null)
  const [clipped, setClipped] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const titles = row.current!
    const measure = (): void => setClipped(titles.scrollWidth > titles.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(titles)
    return () => observer.disconnect()
  }, [])
  const open = (menu: number | 'all') => (event: MouseEvent<HTMLButtonElement>) => {
    const { left, bottom } = event.currentTarget.getBoundingClientRect()
    // The keyboard was on the title (a press with the pointer leaves it where it was): it comes back there when the menu is left without a choice.
    const title = document.activeElement === event.currentTarget
    setShown(menu)
    api()
      .showAppMenu({ x: left, y: bottom, ...(menu === 'all' ? {} : { menu }), field: takesText(document.activeElement as HTMLElement | null), ...(title ? { title: true } : {}) })
      .catch((error: unknown) => console.error('[menu] the menu of the bar did not open:', error instanceof Error ? error.message : String(error)))
      .finally(() => setShown((current) => (current === menu ? null : current)))
  }
  // The press is not let take the keyboard: the field or the page that has it keeps it until the menu opens.
  const keepKeyboard = (event: MouseEvent): void => event.preventDefault()
  const move = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = menuBarMove(event.key, index, APP_MENU_TITLES.length)
    if (next === null) return
    event.preventDefault()
    ;(event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus()
  }
  return (
    <div className="window-menu-bar" role="menubar" aria-label={t('toolbar.barre-des-menus')}>
      <div className="window-menu-titles" role="none" ref={row}>
        {APP_MENU_TITLES.map((title, index) => (
          <button key={title} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={shown === index} tabIndex={index === 0 ? 0 : -1} onMouseDown={keepKeyboard} onClick={open(index)} onKeyDown={move(index)}>
            {t(title)}
          </button>
        ))}
      </div>
      {/* For the mouse: the arrows already reach every title, so Tab does not stop here. */}
      {clipped && (
        <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={shown === 'all'} aria-label={t('toolbar.tous-les-menus')} title={t('toolbar.tous-les-menus')} tabIndex={-1} onMouseDown={keepKeyboard} onClick={open('all')}>
          »
        </button>
      )}
    </div>
  )
}
