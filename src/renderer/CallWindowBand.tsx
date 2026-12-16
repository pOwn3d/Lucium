// The band of the call mini window (docs/maquettes/mini-fenetre-appel/): the handle of the window, « Revenir à l'onglet », the close button and,
// under it while Lucium has granted a screen share, the warning. The page of the call is below, placed by the main process: nothing lies over it.

import { useEffect, useState } from 'react'
import { t } from '@shared/i18n'
import type { CallWindowCommand, CallWindowState } from '@shared/call-window'
import { api } from './api'
import { Icon } from './ui/Icon'

export function CallBand({ state, act }: { state: CallWindowState | null; act: (command: CallWindowCommand) => void }) {
  return (
    <>
      <div className="cw-band">
        <span className="cw-mark" aria-hidden="true">{(state?.site[0] ?? '·').toUpperCase()}</span>
        <span className="cw-name">
          <b>{t('call-window.en-cours')}</b>
          {state?.site && <span className="cw-site">{state.site}</span>}
        </span>
        <button type="button" className="cw-back" aria-label={t('floating-video.revenir-a-l-onglet')} title={t('floating-video.revenir-a-l-onglet')} onClick={() => act({ kind: 'back' })}>
          <Icon name="app-window" />
        </button>
        <button type="button" className="cw-close" aria-label={t('call-window.fermer')} title={t('call-window.fermer')} onClick={() => act({ kind: 'close' })}>
          <Icon name="close" />
        </button>
      </div>
      {state?.warning && (
        <div className="cw-warning" role="status">
          <b aria-hidden="true">⚠</b>
          <p>{t('call-window.partage')}</p>
          <button type="button" onClick={() => act({ kind: 'dismiss-warning' })}>
            {t('call-window.compris')}
          </button>
        </div>
      )}
    </>
  )
}

/** The band in its window, with the state the main process sends. */
export function CallWindowBand({ act }: { act: (command: CallWindowCommand) => void }) {
  const [state, setState] = useState<CallWindowState | null>(null)
  useEffect(() => {
    const stop = api().onCallWindowState(setState)
    act({ kind: 'ready' })
    return stop
  }, [act])
  useEffect(() => {
    document.title = state?.site ? t('call-window.titre', { site: state.site }) : t('call-window.titre-sans-site')
  }, [state?.site])
  return <CallBand state={state} act={act} />
}
