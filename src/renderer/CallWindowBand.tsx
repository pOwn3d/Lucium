// The band of the call mini window (docs/maquettes/mini-fenetre-appel/): the handle of the window, « Revenir à l'onglet », the close button and,
// under it while Lucium has granted a screen share, the warning. The page of the call is below, placed by the main process: nothing lies over it.

import { useEffect, useState } from 'react'
import { mediaClock } from '@shared/media-player'
import { t } from '@shared/i18n'
import type { CallWindowCommand, CallWindowState } from '@shared/call-window'
import { api } from './api'
import { CallControls } from './CallDrawings'
import { Icon } from './ui/Icon'
import { WithSite } from './WithSite'

/** How long the call has lasted, counted here from when it started. */
function Duration({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return <span className="cw-duration">{mediaClock((now - since) / 1000)}</span>
}

export function CallBand({ state, act }: { state: CallWindowState | null; act: (command: CallWindowCommand) => void }) {
  return (
    <>
      <div className={state?.page ? 'cw-band page' : 'cw-band'}>
        <span className="cw-mark" aria-hidden="true">{(state?.site[0] ?? '·').toUpperCase()}</span>
        {state?.page ? (
          <span className="cw-name">
            <b>{state.title || state.site}</b>
            <span className="cw-domain">{state.site}</span>
          </span>
        ) : (
          <span className="cw-name">
            <b>{t('call-window.en-cours')}</b>
            {state?.site && <span className="cw-site">{state.site}</span>}
            {state?.since !== undefined && <Duration since={state.since} />}
          </span>
        )}
        {state?.page && (state.audible || state.muted) && (
          <button type="button" className="cw-mute" aria-label={t(state.muted ? 'ctx.reactiver-le-son' : 'ctx.couper-le-son')} title={t(state.muted ? 'ctx.reactiver-le-son' : 'ctx.couper-le-son')} onClick={() => act({ kind: 'mute' })}>
            <Icon name={state.muted ? 'muted' : 'sound'} />
          </button>
        )}
        <button type="button" className="cw-back" aria-label={t('floating-video.revenir-a-l-onglet')} title={t('floating-video.revenir-a-l-onglet')} onClick={() => act({ kind: 'back' })}>
          <Icon name="app-window" />
        </button>
        <button type="button" className="cw-close" aria-label={t(state?.page ? 'call-window.fermer-page' : 'call-window.fermer')} title={t(state?.page ? 'call-window.fermer-page' : 'call-window.fermer')} onClick={() => act({ kind: 'close' })}>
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
      {state?.commands && state.commands.length > 0 && (
        <div className="cw-controls">
          <CallControls commands={state.commands} onCommand={(kind) => kind !== 'share' && act({ kind: 'control', control: kind })} />
        </div>
      )}
      {state?.ask && (
        <div className="cw-ask">
          <span>
            <WithSite id="floating-site.toujours-pour" site={state.ask} />
          </span>
          <button type="button" onClick={() => act({ kind: 'no-thanks' })}>
            {t('floating-site.non-merci')}
          </button>
          <button type="button" className="primary" onClick={() => act({ kind: 'always' })}>
            {t('floating-site.toujours')}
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
    const bare = t(state?.page ? 'call-window.page-titre-sans-site' : 'call-window.titre-sans-site')
    document.title = state?.site ? t(state.page ? 'call-window.page-titre' : 'call-window.titre', { site: state.site }) : bare
  }, [state?.site, state?.page])
  // The band is of the space of the tab it shows, not of the application (tokens.css turns `data-theme` into `color-scheme`).
  useEffect(() => {
    if (state?.scheme) document.documentElement.dataset.theme = state.scheme
    else delete document.documentElement.dataset.theme
  }, [state?.scheme])
  return <CallBand state={state} act={act} />
}
