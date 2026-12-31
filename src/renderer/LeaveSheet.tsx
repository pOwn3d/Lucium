// "Quitter cette page ?": a page on screen holds the navigation the user started (its `beforeunload` handler), and Lucium asks, under the toolbar,
// in the colours of the theme. "Rester sur la page" is the default (a stray Return keeps what was typed) and is on the right, as the primary button is
// everywhere else; Escape and a click outside stay too; ⌘↩ leaves. The page waits behind the sheet, and nothing else is frozen. The answer goes to the
// main process, which starts the navigation again on "Quitter la page" (main/engine/unload-guard.ts). The site is named by its host, never by its words.

import { useEffect } from 'react'
import type { LeaveRequest } from '@shared/leave-sheet'
import { api } from './api'
import { usePlatform } from './use-platform'
import { commandHeld } from '@shared/keybindings'
import { t } from '@shared/i18n'
import { Button } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './leave-sheet.css'

export function LeaveSheet({ request }: { request: LeaveRequest }) {
  const act = api()
  const platform = usePlatform()
  const answer = (leave: boolean) => act.answerLeave(request.id, leave)
  // The whole sentence is translated; a marker stands where the host goes, so that the host alone is in bold.
  const [before, after] = t('engine.site-demande-une-confirmation-les-modifications-que-vous', { site: '\u0000' }).split('\u0000')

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

  // The frame of every other sheet: its icon in the head, its buttons in a foot of their own. "Rester" is the default (focused, on the right) and answers
  // Return; "Quitter" is the other button. Escape and a click outside stay (the listener above).
  return (
    <div onMouseDown={(e) => (e.target as HTMLElement).classList.contains('lu-scrim') && answer(false)}>
      <Sheet
        name="leave"
        width={420}
        icon="warning"
        gravity="attention"
        alert
        title={t('engine.quitter-ce-site')}
        actions={
          <>
            <Button variant="secondary" dataAction="cancel" onClick={() => answer(true)}>
              {t('engine.quitter')}
            </Button>
            <Button variant="primary" type="submit" dataAction="confirm" autoFocus>
              {t('engine.rester')}
            </Button>
          </>
        }
        onCancel={() => answer(false)}
        onSubmit={() => answer(false)}
      >
        <div className="lu-sheet-form leave-text">
          <p>
            {before}
            <b>{request.site}</b>
            {after}
          </p>
        </div>
      </Sheet>
    </div>
  )
}
