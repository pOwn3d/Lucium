// The strip under the page of a local site (shared/local-site.ts): « Site local · » and the whole address, port included, then four 24 px icon buttons
// (design handoff § 18.7). It sits in the room the shell leaves free at the foot of the page card. The main process checks the tab again before it does anything.

import { useState } from 'react'
import { t } from '@shared/i18n'
import { localStripAddress, type LocalSiteAction } from '@shared/local-site'
import { api } from './api'
import { Icon } from './ui/Icon'
import './ui/ui.css'
import './local-site.css'

export function LocalSiteStrip({ tabId, url }: { tabId: string; url: string }) {
  // Erasing cannot be undone: the first press asks, the second one erases. Leaving the button takes the question back.
  const [asking, setAsking] = useState(false)
  const run = (action: LocalSiteAction) => api().localSiteAction(tabId, action)
  const button = (action: LocalSiteAction, label: string, icon: string) => (
    <button type="button" className="ls-button" title={label} aria-label={label} onClick={() => run(action)}>
      <Icon name={icon} />
    </button>
  )
  const erase = t('local-site.vider-le-cache-et-les-donnees-du-site')
  const address = localStripAddress(url)
  return (
    // `lu` gives the strip the tokens of the new interface (--surface-2, --focus).
    <div className="local-strip lu" role="group" aria-label={t('local-site.site-local')}>
      <span className="ls-label">{t('local-site.site-local')} ·</span>
      <span className="ls-address" title={address}>{address}</span>
      {button('dev-tools', t('local-site.outils-de-developpement'), 'code')}
      {button('reload', t('local-site.recharger-sans-le-cache'), 'reload')}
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
        {asking ? t('local-site.effacer-question') : <Icon name="trash" />}
      </button>
      {button('copy-address', t('local-site.copier-l-adresse'), 'copy')}
    </div>
  )
}
