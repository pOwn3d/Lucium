// « La fenêtre en 4 repères »: the pinned tabs, Today, the spaces and the command bar, on a drawing of the window and in one line each. Lucium has neither
// a strip of tabs nor a classic address bar: this names what stands in their place. Opened from the last step of the first launch guide, in the same
// sheet (`onBack` gives the step back), or from Aide › Prise en main. The keys and the delay are those the person has.

import type { CSSProperties } from 'react'
import { DISCOVER_REQUEST } from '@shared/discover'
import { t } from '@shared/i18n'
import { effectiveAccelerator, formatAccelerator } from '@shared/keybindings'
import type { Settings } from '@shared/model'
import { platformOf, type PlatformId } from '@shared/platform'
import { sidebarPlacement } from '@shared/window-sidebar'
import { api, useSnapshot } from './api'
import { Button } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './first-launch.css'

/** What happens to a tab of Today left alone, by the delay of the settings (0: never archived). */
export function todayWords(hours: number): string {
  if (!(hours > 0)) return t('landmarks.aujourdhui-jamais')
  return hours <= 24 ? t('landmarks.aujourdhui-heures', { count: hours }) : t('landmarks.aujourdhui-jours', { count: Math.round(hours / 24) })
}

/** The four lines, in the order of the numbers of the drawing. */
export function landmarkLines(settings: Pick<Settings, 'keyBindings' | 'autoArchiveHours'>, platform: PlatformId): Array<{ id: string; name: string; key?: string; text: string }> {
  const keyOf = (id: string): string | undefined => {
    const keys = effectiveAccelerator(id, settings.keyBindings, platform)
    return keys ? formatAccelerator(keys, platform) : undefined
  }
  const previous = keyOf('previousSpace')
  const next = keyOf('nextSpace')
  return [
    { id: 'pinned', name: t('landmarks.epingles'), text: t('landmarks.epingles-texte') },
    { id: 'today', name: t('landmarks.aujourdhui'), text: todayWords(settings.autoArchiveHours) },
    { id: 'spaces', name: t('landmarks.espaces'), text: previous && next ? t('landmarks.espaces-texte', { previous, next }) : t('landmarks.espaces-texte-sans-touche') },
    { id: 'command', name: t('landmarks.barre'), key: keyOf('openLocation'), text: t('landmarks.barre-texte') }
  ]
}

/** Where each number stands on the drawing: 4 px at the right of its landmark. */
const NUMBERS: CSSProperties[] = [{ top: 24, left: 116 }, { top: 93, left: 116 }, { top: 150, left: 32 }, { top: 26, left: 'calc(128px + (100% - 140px - 220px) / 2 + 224px)' }]

export function WindowLandmarks({ onBack }: { onBack?: () => void }) {
  const act = api()
  const snapshot = useSnapshot()
  if (!snapshot) return null
  const { settings } = snapshot.state
  const close = () => act.closeOverlay()
  return (
    <Sheet
      width={520}
      name="landmarks"
      icon="sidebar"
      title={t('landmarks.titre')}
      onCancel={onBack ?? close}
      footStart={onBack && <Button onClick={onBack}>{t('import-sheet.retour')}</Button>}
      actions={
        <>
          <Button variant="text" onClick={() => act.openOverlay(DISCOVER_REQUEST)}>
            {t('discover.lien-bienvenue')}
          </Button>
          <Button variant="primary" autoFocus onClick={close}>
            {t('first-launch.c-est-pret')}
          </Button>
        </>
      }
    >
      <div className="lu-sheet-form">
        <div className="wl-window" aria-hidden="true" data-right={sidebarPlacement(settings, snapshot.windowSidebar).right || undefined}>
          <span className="wl-bar" />
          <span className="wl-tile" style={{ top: 12 }} />
          <span className="wl-tile" style={{ top: 38 }} />
          <span className="wl-rule" />
          {[76, 96, 116].map((top) => (
            <span key={top} className="wl-row" style={{ top }} />
          ))}
          <span className="wl-space" />
          <span className="wl-page" />
          <span className="wl-command" />
          {NUMBERS.map((place, index) => (
            <span key={index} className="wl-number" style={place}>
              {index + 1}
            </span>
          ))}
        </div>
        <ol className="wl-lines">
          {landmarkLines(settings, platformOf(snapshot.platform)).map((line, index) => (
            <li key={line.id}>
              <span className="wl-number" aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <span className="wl-name">
                  {line.name}
                  {line.key && <kbd>{line.key}</kbd>}
                </span>
                <p>{line.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Sheet>
  )
}
