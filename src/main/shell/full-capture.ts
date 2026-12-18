// The full-page capture as the person sees it: past a second, a notice says it is under way, with its bar and « Annuler (Échap) ». Cancelled
// (the button or Escape), it gives null: nothing is saved, copied or reported as an error. Out of Electron, so that a test can run it.

import { t } from '@shared/i18n'
import type { CaptureJob } from '../engine/port-page'

/** A shorter capture shows nothing: a notice that flashes by says nothing. */
export const CAPTURE_NOTICE_DELAY_MS = 1000
/** Longer than any capture: the notice is taken away when the capture ends, not by its own clock. */
const CAPTURE_NOTICE_STAYS_MS = 30 * 60_000

type Progress = { progress: { done: number; total: number } }

export interface FullCaptureHost {
  /** Shows the notice and gives its id. */
  show(message: string, action: { label: string; run: () => void }, durationMs: number, more: Progress): number
  revise(id: number, message: string, more: Progress): void
  dismiss(id: number): void
  /** The picture stops at `maxHeight` px. */
  cut(maxHeight: number): void
  /** The places a key can come from; each starts to listen and gives the way to stop. */
  keys: Array<(listener: (key: { type: string; key: string }) => void) => (() => void) | undefined>
}

interface CapturablePage {
  capture(full: boolean, region?: undefined, onCut?: (maxHeight: number) => void, job?: CaptureJob): Promise<Buffer>
}

export async function cancellableCapture(host: FullCaptureHost, page: CapturablePage): Promise<Buffer | null> {
  const abort = new AbortController()
  const message = t('capture.page-entiere-en-cours')
  let percent = 0
  let notice: number | null = null
  let cutAt: number | null = null
  const bar = (): Progress => ({ progress: { done: percent, total: 100 } })
  const timer = setTimeout(() => {
    if (!abort.signal.aborted) notice = host.show(message, { label: t('capture.annuler-echap'), run: () => abort.abort() }, CAPTURE_NOTICE_STAYS_MS, bar())
  }, CAPTURE_NOTICE_DELAY_MS)
  const stopListening = host.keys.map((listen) =>
    listen((key) => {
      if (key.type !== 'keyDown' || key.key !== 'Escape') return
      abort.abort()
      if (notice !== null) host.dismiss(notice)
    })
  )
  try {
    const png = await page.capture(true, undefined, (max) => (cutAt = max), {
      signal: abort.signal,
      progress: (value) => {
        percent = value
        if (notice !== null) host.revise(notice, message, bar())
      }
    })
    if (abort.signal.aborted) return null
    // Said once the capture's own notice is gone: it would have taken its place, and the button with it.
    if (notice !== null) host.dismiss(notice)
    notice = null
    if (cutAt !== null) host.cut(cutAt)
    return png
  } catch (error) {
    if (!abort.signal.aborted) throw error
    // The cancel is what was asked: not a failure to report. What else went wrong with it is still written down.
    if (error !== abort.signal.reason) console.warn('[capture] the cancelled full-page capture ended on an error:', error)
    return null
  } finally {
    clearTimeout(timer)
    if (notice !== null) host.dismiss(notice)
    for (const stop of stopListening) stop?.()
  }
}
