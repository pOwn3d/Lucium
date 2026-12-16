import { useEffect, useState } from 'react'
import { autoReloadLabel, autoReloadTooltip, countdownText } from '@shared/auto-reload'
import type { AutoReload } from '@shared/model'
import { t } from '@shared/i18n'
import { api } from './api'
import './auto-reload.css'
import { SizedIcon } from './ui/SizedIcon'

/**
 * Re-renders the caller once a second, on the second the countdown rolls over, while `endsAt` is in the future; returns the ms left
 * (null without a countdown). The timer lives only as long as the mark does and stops when the countdown ends: no publication per second.
 */
function useMsLeft(endsAt: number | undefined): number | null {
  const [, tick] = useState(0)
  useEffect(() => {
    if (endsAt === undefined) return undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const next = (): void => {
      const left = endsAt - Date.now()
      if (left <= 0) return
      timer = setTimeout(() => {
        tick((n) => n + 1)
        next()
      }, left % 1000 || 1000)
    }
    tick((n) => n + 1)
    next()
    return () => clearTimeout(timer)
  }, [endsAt])
  return endsAt === undefined ? null : endsAt - Date.now()
}

/** How much of the wait has gone, from 0 (just reloaded) to 1 (about to reload). */
export const autoReloadShare = (msLeft: number, seconds: number): number => Math.min(1, Math.max(0, 1 - msLeft / (seconds * 1000)))

/** The ring that fills round the icon of a tab that reloads itself. Drawn only: the mark at the end of the row says the time left and stops it. */
export function AutoReloadRing({ autoReload, reloadAt }: { autoReload: AutoReload; reloadAt?: number | undefined }) {
  const left = useMsLeft(reloadAt)
  if (left === null || left <= 0) return null
  return (
    <svg className="auto-reload-ring" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="track" cx="12" cy="12" r="10.5" pathLength="100" />
      <circle className="arc" cx="12" cy="12" r="10.5" pathLength="100" strokeDasharray={`${Math.round(autoReloadShare(left, autoReload.seconds) * 100)} 100`} />
    </svg>
  )
}

/**
 * The mark on the row of a tab that reloads itself: a small circular arrow after the title and the time left ("12 s", "1:05"), dimmed.
 * Under the pointer it becomes the button that stops the reloading. Only tabs that have the setting wear it; the other rows are unchanged.
 */
export function AutoReloadMark({ tabId, autoReload, reloadAt }: { tabId: string; autoReload: AutoReload; reloadAt?: number | undefined }) {
  const left = useMsLeft(reloadAt)
  const counting = left !== null && left > 0
  const stop = t('auto-reload-mark.arreter-le-rechargement-automatique')
  const info = counting ? t('auto-reload-mark.rechargement-dans-left-toutes-les-every', { left: autoReloadLabel(Math.ceil(left / 1000)), every: autoReloadLabel(autoReload.seconds) }) : autoReloadTooltip(autoReload.seconds)
  return (
    <button
      type="button"
      className="auto-reload-mark"
      title={`${info}\n${stop}`}
      aria-label={`${stop}. ${info}`}
      onClick={(e) => {
        e.stopPropagation()
        void api().dispatch({ type: 'tab/auto-reload', id: tabId, seconds: null })
      }}
    >
      <span className="auto-reload-face">
        <SizedIcon name="reload" size={12} />
        {counting && <span className="auto-reload-left">{countdownText(left)}</span>}
      </span>
      <SizedIcon name="close" size={12} className="auto-reload-stop" />
    </button>
  )
}
