// A button of « Actualiser les onglets », of the header of Today and of the head of the docked sidebar.

import type { CSSProperties, ReactNode } from 'react'
import { reloadButtonBusyLabel, type ReloadRunView } from '@shared/reload-all'

/** How far a job is, from 0 to 1, for the bar of its notice or of its button. */
export function progressShare(progress: { done: number; total: number }): number {
  if (!(progress.total > 0)) return 0
  return Math.min(1, Math.max(0, progress.done / progress.total))
}

/**
 * A button of « Actualiser tous les onglets ». `run`: its run goes on; the button says so (`busy`, its name says how far and that a click offers to
 * stop it), turns its icon and fills the bar under it.
 */
export function ReloadButton({ className, label, run, onClick, children }: { className: string; label: string; run: ReloadRunView | undefined; onClick: () => void; children: ReactNode }) {
  const name = run ? reloadButtonBusyLabel(run) : label
  return (
    <button className={run ? `${className} busy` : className} title={name} aria-label={name} onClick={onClick} style={run ? ({ '--reload-progress': progressShare(run) } as CSSProperties) : undefined}>
      {children}
    </button>
  )
}
