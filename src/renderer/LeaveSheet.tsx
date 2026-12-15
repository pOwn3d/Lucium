// "Quitter ce site ?": a page on screen holds the navigation the user started (its `beforeunload` handler), and Lucium asks, under the toolbar,
// in the colours of the theme. "Rester" is the default (a stray Return keeps what was typed) and is on the right, as the primary button is everywhere else;
// Escape and a click outside stay too; ⌘↩ leaves. The page waits behind the sheet, and nothing else is frozen. The answer goes to the main process, which
// starts the navigation again on "Quitter" (main/engine/unload-guard.ts).

import { useEffect } from 'react'
import type { LeaveRequest } from '@shared/leave-sheet'
import { api } from './api'
import { usePlatform } from './use-platform'
import { commandHeld } from '@shared/keybindings'
import { commandPress } from '@shared/platform'
import { t } from '@shared/i18n'
import { Dialog } from './ui/surfaces'

export function LeaveSheet({ request }: { request: LeaveRequest }) {
  const act = api()
  const platform = usePlatform()
  const answer = (leave: boolean) => act.answerLeave(request.id, leave)

  // Escape stays and ⌘↩ (Ctrl+Enter away from macOS) leaves, wherever the focus is while the sheet is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const leave = e.key === 'Enter' && commandHeld(e, platform)
      if (e.key !== 'Escape' && !leave) return
      e.preventDefault()
      e.stopImmediatePropagation()
      act.answerLeave(request.id, leave)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [act, request.id, platform])

  // "Rester" is the confirm side (the default, focused, on the right); "Quitter" is the other button. Escape and a click outside stay (the listener above).
  return (
    <div onMouseDown={(e) => (e.target as HTMLElement).classList.contains('lu-scrim') && answer(false)}>
      <Dialog
        name="leave"
        gravity="attention"
        from={request.site}
        title={t('engine.quitter-ce-site')}
        cancelLabel={
          <>
            {t('engine.quitter')}
            <kbd>{commandPress('↩', platform)}</kbd>
          </>
        }
        confirmLabel={
          <>
            {t('engine.rester')}
            <kbd>↩</kbd>
          </>
        }
        onCancel={() => answer(true)}
        onConfirm={() => answer(false)}
      >
        <p>{t('leave.ce-site-demande-une-confirmation-les-modifications')}</p>
      </Dialog>
    </div>
  )
}
