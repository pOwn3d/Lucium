// Lucium opened straight from the disk image (or from where macOS copies a quarantined download) runs, then fails its first update: the volume cannot
// be written. So it says so at launch and offers to move itself, instead of after the failure.

import { accessSync, constants } from 'node:fs'
import { t } from '@shared/i18n'

/** `…/Lucium.app` of the executable `…/Lucium.app/Contents/MacOS/Lucium`. */
export const bundleOf = (exePath: string): string => exePath.replace(/\/Contents\/MacOS\/[^/]+$/, '')

export const canWrite = (path: string): boolean => {
  try {
    accessSync(path, constants.W_OK)
    return true
  } catch {
    // Not writable (a read-only volume answers EROFS): the answer the caller asked for, not a failure.
    return false
  }
}

/** A copy that no update can replace: translocated by macOS, or on a volume that is read only. A copy kept on a writable external disk is left alone. */
export function runsFromImage(exePath: string, writable: (path: string) => boolean = canWrite): boolean {
  if (exePath.includes('/AppTranslocation/')) return true
  return exePath.startsWith('/Volumes/') && !writable(bundleOf(exePath))
}

export interface MoveDeps {
  ask(options: { type: 'question' | 'warning'; message: string; detail: string; buttons: string[]; defaultId: number; cancelId: number }): Promise<{ response: number }>
  /** The same box, answered at once: the move asks its question in the middle of its work. */
  askNow(options: { type: 'warning'; message: string; detail: string; buttons: string[]; defaultId: number; cancelId: number }): number
  move(conflictHandler: (conflict: 'exists' | 'existsAndRunning') => boolean): boolean
  showError(title: string, detail: string): void
  log(line: string, error: unknown): void
}

/** Offers the move. The copy already in Applications is only replaced on a yes of its own, never while it runs. */
export async function offerMoveToApplications(deps: MoveDeps): Promise<void> {
  const { response } = await deps.ask({ type: 'question', message: t('move-app.message'), detail: t('move-app.detail'), buttons: [t('move-app.deplacer'), t('move-app.plus-tard')], defaultId: 0, cancelId: 1 })
  if (response !== 0) return
  try {
    // On success Electron quits this copy and opens the moved one; `false` means that the person said no to the system or to the replacement.
    deps.move((conflict) => {
      if (conflict === 'existsAndRunning') {
        deps.showError(t('move-app.echec'), t('move-app.deja-ouvert'))
        return false
      }
      return deps.askNow({ type: 'warning', message: t('move-app.remplacer'), detail: t('move-app.remplacer-detail'), buttons: [t('move-app.remplacer-oui'), t('move-app.plus-tard')], defaultId: 1, cancelId: 1 }) === 0
    })
  } catch (error) {
    deps.log('[applications] Lucium could not be moved to the Applications folder:', error)
    deps.showError(t('move-app.echec'), String((error as Error).message ?? error))
  }
}
