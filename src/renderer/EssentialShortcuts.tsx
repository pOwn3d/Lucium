// The sheet « Les 6 raccourcis essentiels »: a key pressed while it is open lights its card instead of running the command.

import { useEffect, useRef, useState } from 'react'
import { t } from '@shared/i18n'
import { essentialCards, essentialPressed } from '@shared/essential-shortcuts'
import { keyLayoutOf, type KeyLayout } from '@shared/keybindings'
import { platformOf } from '@shared/platform'
import { api, useSnapshot } from './api'
import { readKeyboardCharacters } from './keyboard-layout'
import { Button } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './templates/primitives.css'
import './shortcut-help.css'

export function EssentialShortcuts() {
  const snapshot = useSnapshot()
  const [tried, setTried] = useState<ReadonlySet<string>>(new Set())
  const layout = useRef<KeyLayout | undefined>(undefined)
  const settings = snapshot?.state.settings
  const platform = platformOf(snapshot?.platform)
  const cards = settings ? essentialCards(settings.keyBindings, settings, platform) : []

  useEffect(() => {
    let current = true
    void readKeyboardCharacters().then((read) => {
      if (current && read) layout.current = keyLayoutOf(read)
    })
    return () => {
      current = false
    }
  }, [])
  // Before the menus: a press the page prevents does not reach the accelerator of the menu, so ⌘W lights its card and closes nothing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const id = essentialPressed(cards, event, platform, layout.current)
      if (!id) return
      event.preventDefault()
      event.stopPropagation()
      setTried((now) => new Set(now).add(id))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  if (!snapshot || !settings) return null

  const leave = (): void => api().closeOverlay()
  const all = (): void => {
    api().closeOverlay()
    // The sheet of every shortcut is a function of its own: with it off, the list of the Settings stands in for it.
    api().openOverlay(settings.shortcutHelp ? { panel: 'shortcuts' } : { panel: 'settings', pane: 'keyboard', anchor: 'shortcuts' })
  }

  return (
    <Sheet
      width={440}
      name="essential-shortcuts"
      icon="keyboard"
      title={t('essentials.titre', { count: cards.length })}
      footStart={
        <Button variant="text" onClick={all}>
          {t('essentials.tous')}
        </Button>
      }
      actions={
        <Button variant="primary" onClick={leave}>
          {t('essentials.termine')}
        </Button>
      }
      onCancel={leave}
    >
      <p className="es-intro">{t('essentials.aide')}</p>
      <ul className="es-cards" aria-live="polite">
        {cards.map((card) => (
          <li key={card.id} className={tried.has(card.id) ? 'es-card tried' : 'es-card'} data-command={card.id}>
            {card.keys ? <kbd className="tk-kbd">{card.keys}</kbd> : <span className="es-none">{t('settings-shortcuts.aucun')}</span>}
            <span className="es-label">{t(card.label)}</span>
            {card.off && <span className="es-note">{t('shortcut-help.fonction-coupee')}</span>}
            {tried.has(card.id) && (
              <span className="es-done">
                <span aria-hidden="true">✓ </span>
                {t('essentials.essaye')}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
