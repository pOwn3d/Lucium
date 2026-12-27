import { useEffect } from 'react'
import { t } from '@shared/i18n'
import { api } from './api'
import { tipProps } from './tooltip'

/** Three lines: the button that stands for the menu bar of a window that has none. */
export const AppMenuIcon = () => (
  <svg viewBox="0 0 20 20" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.500 6h13M3.500 10h13M3.500 14h13" />
  </svg>
)

/**
 * Alt+F or F10 (Windows, Linux; main/shell/menu.ts): the ☰ on screen is pressed, so that the menu opens where a click would open it. Without a ☰, the
 * first title of the menu bar drawn in the window is; with neither (both bars hidden), the menu opens at the top of the window.
 */
export function useAppMenuKey(): void {
  useEffect(
    () =>
      api().onOpenAppMenu(() => {
        const button = document.querySelector<HTMLButtonElement>('.app-menu-button') ?? document.querySelector<HTMLButtonElement>('.window-menu-titles button')
        if (button) button.click()
        else void api().showAppMenu({ x: 8, y: 8, short: true })
      }),
    []
  )
}

/**
 * The button ☰ (Windows): the system's buttons lie over the window and the page draws its title bar, so the window has no menu bar; this opens the same menu, with
 * the same shortcuts, under the button. The main process reads the point again (`showAppMenu`).
 */
export function AppMenuButton({ className, word }: { className: string; word?: boolean }) {
  return (
    <button
      className={`${className} app-menu-button`}
      aria-label={t('toolbar.menu-de-lucium')}
      aria-haspopup="menu"
      {...tipProps(t('toolbar.menu-de-lucium'))}
      onClick={(event) => {
        const { left, bottom } = event.currentTarget.getBoundingClientRect()
        void api().showAppMenu({ x: left, y: bottom, short: true })
      }}
    >
      <AppMenuIcon />
      {word && <span className="app-menu-word">{t('toolbar.menu')}</span>}
    </button>
  )
}
