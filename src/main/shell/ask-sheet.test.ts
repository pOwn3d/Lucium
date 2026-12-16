// The question of Lucium in a window: shown only where someone can see it, answered once with a button it offers, cancelled when it is closed or the
// window goes out of sight. The methods of the class run on a stand-in of the window and of the layer of the panels.

import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import type { AskSheetAnswer, AskSheetContent } from '@shared/ask-sheet'
import { BrowserDialogs } from './browser-dialogs'

const content: AskSheetContent = { name: 'quit', tone: 'question', icon: 'window', title: 'Quitter ?', lines: [], bullets: false, buttons: ['Quitter', 'Annuler'], cancelId: 1, defaultId: 0 }

interface Stand {
  askSheet(content: AskSheetContent): Promise<AskSheetAnswer> | null
  answerAsk(id: string, response: unknown, checked: unknown): void
  overlayRequest: { panel: string; request?: { id: string } } | null
}

function stand(patch: { visible?: boolean; minimized?: boolean; open?: string; refused?: boolean } = {}) {
  const win = Object.assign(new EventEmitter(), { isDestroyed: () => false, isVisible: () => patch.visible ?? true, isMinimized: () => patch.minimized ?? false, focus: vi.fn() })
  const browser = Object.create(BrowserDialogs.prototype) as Stand
  Object.assign(browser, {
    win,
    askPending: null,
    askCounter: 0,
    overlayRequest: patch.open ? { panel: patch.open } : null,
    openOverlay: (request: Stand['overlayRequest']) => {
      if (!patch.refused) browser.overlayRequest = request
    },
    closeOverlay: () => (browser.overlayRequest = null)
  })
  return { browser, win }
}

describe('a question of Lucium in a window', () => {
  it('is answered once, with a button it offers, and the panel closes', async () => {
    const { browser } = stand()
    const answered = browser.askSheet(content)!
    browser.answerAsk('ask-9', 0, false)
    browser.answerAsk('ask-1', 7, false)
    expect(browser.overlayRequest?.panel).toBe('ask')
    browser.answerAsk('ask-1', 0, false)
    expect(await answered).toEqual({ response: 0, checked: false })
    expect(browser.overlayRequest).toBeNull()
  })

  it.each(['hide', 'minimize', 'closed'])('is cancelled when the window says « %s »', async (event) => {
    const { browser, win } = stand()
    const answered = browser.askSheet(content)!
    win.emit(event)
    expect(await answered).toEqual({ response: 1, checked: false })
    expect(win.listenerCount(event)).toBe(0)
  })

  it.each([{ visible: false }, { minimized: true }, { open: 'settings' }, { refused: true }])('is left to the box of the system (%o)', (patch) => {
    expect(stand(patch).browser.askSheet(content)).toBeNull()
  })

  it('takes the place of the command bar', () => {
    expect(stand({ open: 'commandbar' }).browser.askSheet(content)).not.toBeNull()
  })
})
