// The strip under the page of a local site (shared/local-site.ts): the whole address, port included, and four buttons. It sits in the room
// the shell leaves free at the foot of the page card. The main process checks the tab again before it does anything.

import { useState, type ReactNode } from 'react'
import { t } from '@shared/i18n'
import { localStripAddress, type LocalSiteAction } from '@shared/local-site'
import { api } from './api'
import './local-site.css'

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export function LocalSiteStrip({ tabId, url }: { tabId: string; url: string }) {
  // Erasing cannot be undone: the first press asks, the second one erases. Leaving the button takes the question back.
  const [asking, setAsking] = useState(false)
  const run = (action: LocalSiteAction) => api().localSiteAction(tabId, action)
  const button = (action: LocalSiteAction, label: string, glyph: ReactNode) => (
    <button type="button" className="ls-button" title={label} aria-label={label} onClick={() => run(action)}>
      <Glyph>{glyph}</Glyph>
    </button>
  )
  const erase = t('local-site.effacer-les-donnees-du-site')
  const address = localStripAddress(url)
  return (
    <div className="local-strip" role="group" aria-label={t('local-site.site-local')}>
      <span className="ls-address" title={address}>{address}</span>
      {button('dev-tools', t('local-site.outils-de-developpement'), <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" />)}
      {button('reload', t('local-site.recharger-sans-le-cache'), <path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v3h-3" />)}
      <button
        type="button"
        className={`ls-button${asking ? ' asking' : ''}`}
        title={erase}
        aria-label={asking ? `${t('local-site.effacer-question')} ${erase}` : erase}
        onClick={() => {
          if (!asking) return setAsking(true)
          setAsking(false)
          run('clear-data')
        }}
        onBlur={() => setAsking(false)}
        onKeyDown={(e) => e.key === 'Escape' && setAsking(false)}
      >
        {asking ? t('local-site.effacer-question') : <Glyph><path d="M3 4.5h10M6.5 4V2.5h3V4M4.5 4.5l.6 9h5.8l.6-9" /></Glyph>}
      </button>
      {button('copy-address', t('local-site.copier-l-adresse'), <path d="M5.5 5.5h8v8h-8zM3 10.5H2.5v-8h8V3" />)}
    </div>
  )
}
