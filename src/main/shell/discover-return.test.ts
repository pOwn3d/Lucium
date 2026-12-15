// The way back of « Essayer » (discover-return.ts): the panel closes in every case, and only « Essayer » of Découvrir Lucium leaves the message that opens it again.

import { beforeEach, describe, expect, it } from 'vitest'
import { DISCOVER_REQUEST, DISCOVER_RETURN_MS } from '@shared/discover'
import { ACTION_NOTICE_MS } from '@shared/toast'
import { setLanguage, t } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import { closeOverlayOffering, type OverlayCloser } from './discover-return'

function fake() {
  const log: string[] = []
  const toasts: Array<{ message: string; label: string | undefined; ms: number | undefined; run: (() => void) | undefined }> = []
  const opened: OverlayRequest[] = []
  const browser: OverlayCloser = {
    closeOverlay: () => void log.push('close'),
    openOverlay: (request) => void opened.push(request),
    showToast: (message, action, ms) => void toasts.push({ message, label: action?.label, ms, run: action?.run })
  }
  return { browser, log, toasts, opened }
}

beforeEach(() => setLanguage('fr'))

describe('closeOverlayOffering', () => {
  it('closes the panel and leaves a message with the way back after « Essayer »', () => {
    const { browser, log, toasts } = fake()
    closeOverlayOffering(browser, 'discover')
    expect(log).toEqual(['close'])
    expect(toasts).toHaveLength(1)
    expect(toasts[0]!.message).toBe(t('discover.retour-message'))
    expect(toasts[0]!.label).toBe(t('discover.retour-action'))
    expect(toasts[0]!.message.length).toBeLessThanOrEqual(60)
  })

  it('lasts longer than an ordinary notice with an action, and the button opens the panel again', () => {
    const { browser, toasts, opened } = fake()
    closeOverlayOffering(browser, 'discover')
    expect(toasts[0]!.ms).toBe(DISCOVER_RETURN_MS)
    expect(DISCOVER_RETURN_MS).toBeGreaterThan(ACTION_NOTICE_MS)
    toasts[0]!.run!()
    expect(opened).toEqual([DISCOVER_REQUEST])
  })

  it('only closes the panel for Fermer, Échap, « Régler » (nothing, or anything else the message carries)', () => {
    for (const comeBack of [undefined, null, 'settings', 'DISCOVER', 1, {}, ['discover']]) {
      const { browser, log, toasts } = fake()
      closeOverlayOffering(browser, comeBack)
      expect(log, String(comeBack)).toEqual(['close'])
      expect(toasts, String(comeBack)).toEqual([])
    }
  })

  it('says it in the three languages, in one line of 60 characters at most', () => {
    for (const language of ['fr', 'en', 'es'] as const) {
      setLanguage(language)
      expect(t('discover.retour-message').length).toBeLessThanOrEqual(60)
      expect(t('discover.retour-action')).not.toBe('discover.retour-action')
    }
  })
})
