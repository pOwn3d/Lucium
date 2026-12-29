// The popover of the key of the address field (Toolbar.tsx `PasswordKey`): the login a page was just given, to save in one gesture, or never for this
// site. The password itself never comes here: the interface is told the site and the name (shared/passwords.ts, `CaptureView`). The answer is said by a
// notice of the window, since the popover is gone by then; with the vault closed, « Déverrouiller et enregistrer » opens the vault's panel instead.

import { useEffect, useState } from 'react'
import { t } from '@shared/i18n'
import { PASSWORD_LIMITS, type CaptureAnswer, type CaptureView, type PasswordsView } from '@shared/passwords'
import type { PlusAnchor } from '@shared/plus-menu'
import { api, useSnapshot } from './api'
import { Button } from './ui/controls'
import { Popover } from './ui/surfaces'
import './password-offer.css'

type Offer = { capture: CaptureView; vault: PasswordsView['vault'] }

export function PasswordOffer({ anchor }: { anchor: PlusAnchor }) {
  const snapshot = useSnapshot()
  const held = snapshot === null || snapshot.passwordOffer !== undefined
  const [offer, setOffer] = useState<Offer | 'failed' | null>(null)
  useEffect(() => {
    let live = true
    // Three minutes over, or answered in the panel meanwhile: there is nothing left to ask.
    if (!held) api().closeOverlay()
    else
      void api()
        .passwords({ kind: 'status' })
        .then(({ view }) => {
          if (!live) return
          if (view.capture) setOffer({ capture: view.capture, vault: view.vault })
          else api().closeOverlay()
        })
        .catch((error: unknown) => {
          console.error('[passwords] the login on offer could not be read:', error instanceof Error ? error.name : typeof error)
          if (live) setOffer('failed')
        })
    return () => {
      live = false
    }
  }, [held])
  const close = () => api().closeOverlay()
  if (offer === null) return null
  if (offer === 'failed')
    return (
      <Popover anchor={anchor} side="bottom" align="end" title={t('password-offer.titre-court')} onClose={close}>
        <p className="lu-popover-help" role="alert">{t('password-offer.lecture-impossible')}</p>
      </Popover>
    )
  const { capture, vault } = offer
  const update = capture.kind === 'update'
  // The popover goes first: the panel of the vault, opened by the answer, must not be closed with it.
  const answer = (op: CaptureAnswer) => {
    close()
    api()
      .passwords({ kind: 'capture', op, offer: capture.offer })
      .catch((error: unknown) => console.error('[passwords] the login on offer could not be answered:', error instanceof Error ? error.name : typeof error))
  }
  const label = vault === 'locked' ? t('pwd.deverrouiller-et-enregistrer') : vault === 'none' ? t('pwd.enregistrer') : update ? t('passwords-panel.mettre-a-jour') : t('passwords-panel.enregistrer')
  return (
    <Popover
      anchor={anchor}
      side="bottom"
      align="end"
      wide
      className="password-offer"
      title={t(update ? 'pwd.mettre-a-jour-le-mot-de-passe-pour-host' : 'pwd.enregistrer-le-mot-de-passe-pour-host', { host: capture.host })}
      onClose={close}
      foot={
        <>
          <Button variant="text" onClick={() => answer('refuse')}>
            {t('pwd.jamais-pour-ce-site')}
          </Button>
          <Button variant="primary" autoFocus onClick={() => answer('save')}>
            {label}
          </Button>
        </>
      }
    >
      <div className="password-offer-login">
        <span>{capture.username || t('password-offer.sans-identifiant')}</span>
        <span role="img" aria-label={t('password-offer.mot-de-passe-masque')}>
          ••••••••••
        </span>
      </div>
      <p className="lu-popover-help">{update ? t('password-offer.remplace') : t('password-offer.garde-minutes', { minutes: PASSWORD_LIMITS.captureTtlMs / 60_000 })}</p>
    </Popover>
  )
}
