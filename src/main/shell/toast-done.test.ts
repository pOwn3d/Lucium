// A notice that only confirms an action stays three seconds and says so to the view that draws it; one with a button is never a mere confirmation.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toastMessage } from '@shared/message-queue'
import { ToastClock } from '@shared/toast'

vi.mock('electron', () => ({ app: { getPath: () => '', isPackaged: false, getLocale: () => 'fr' } }))

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

async function shown(action: boolean, done: boolean) {
  const { BrowserCommands } = await import('./browser-commands')
  const prototype = (BrowserCommands as unknown as { prototype: Record<string, (...args: unknown[]) => void> }).prototype
  const self: Record<string, unknown> = {
    toastTimer: null,
    toastCounter: 0,
    toastClock: new ToastClock(),
    noticeLog: { record: () => undefined },
    guestWords: (words: string) => words,
    publish: () => undefined,
    layout: () => undefined,
    presentToast: prototype['presentToast'],
    dismissToast: vi.fn()
  }
  prototype['showToast']!.call(self, 'Lien copié', action ? { label: 'Annuler', run: () => undefined } : undefined, undefined, done ? { done: true } : {})
  return self as unknown as { toast: Parameters<typeof toastMessage>[0]; dismissToast: ReturnType<typeof vi.fn> }
}

describe('a notice that confirms', () => {
  it('is drawn as a confirmation and goes after three seconds', async () => {
    const self = await shown(false, true)
    expect(toastMessage(self.toast).done).toBe(true)
    vi.advanceTimersByTime(2999)
    expect(self.dismissToast).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(self.dismissToast).toHaveBeenCalled()
  })

  it('keeps five seconds for a plain notice, and ten for one with a button, marked or not', async () => {
    expect((await shown(false, false)).toast.durationMs).toBe(5000)
    const withButton = await shown(true, true)
    expect(withButton.toast.durationMs).toBe(10_000)
    expect(toastMessage(withButton.toast).done).toBeUndefined()
  })
})
