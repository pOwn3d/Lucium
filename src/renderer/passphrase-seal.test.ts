// @vitest-environment happy-dom
// « Exporter cet espace… » in one sheet (design handoff § 12.3), mounted in a document: « Chiffré » or « Sans chiffrement », the phrase twice when sealed, the
// warning, and what the sheet answers to the main process (the phrase, an empty text for the file without encryption, null to give up). The main
// process side (what each answer leads to) is in main/shell/space-transfer.test.ts.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { LuciumApi, PassphraseRequest } from '@shared/ipc'
import { PassphrasePrompt } from './PassphrasePrompt'
import { button, click, mount, settle, type, type Mounted } from './dom.test-support'

const REQUEST: PassphraseRequest = { id: 'pass-1', title: 'Exporter l’espace « Travail »', message: 'Le fichier garde les onglets.', seal: true }
const PHRASE = 'une phrase assez longue'

let answerPassphrase: ReturnType<typeof vi.fn<(id: string, passphrase: string | null) => void>>
let mounted: Mounted | null = null

const sheet = (): HTMLElement => {
  mounted = mount(createElement(PassphrasePrompt, { request: REQUEST }))
  return mounted.container
}
const fields = (container: Element): HTMLInputElement[] => [...container.querySelectorAll<HTMLInputElement>('input[type="password"]')]
const main = (container: Element): HTMLButtonElement => button(container, t('space-transfer.exporter'))

beforeEach(() => {
  setLanguage('fr')
  answerPassphrase = vi.fn()
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = { answerPassphrase }
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the sheet of « Exporter cet espace… »', () => {
  it('holds the question in one sheet: what the file keeps, « Chiffré » chosen, the phrase twice, the warning, and the main button off', () => {
    const container = sheet()
    expect(container.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull()
    expect(container.textContent).toContain(REQUEST.title)
    expect(container.textContent).toContain(REQUEST.message)
    expect([...container.querySelectorAll('[role="radio"]')].map((radio) => [radio.textContent, radio.getAttribute('aria-checked')])).toEqual([
      [t('space-transfer.chiffre'), 'true'],
      [t('space-transfer.sans-chiffrement'), 'false']
    ])
    expect(fields(container)).toHaveLength(2)
    expect(container.textContent).toContain(t('space-transfer.sans-cette-phrase-le-fichier-ne-s-ouvre-plus'))
    expect(main(container).getAttribute('aria-disabled')).toBe('true')
  })

  it('answers the phrase once both are typed alike and long enough, and empties the fields', async () => {
    const container = sheet()
    const [first, second] = fields(container)
    type(first!, PHRASE)
    type(second!, `${PHRASE}.`)
    expect(main(container).getAttribute('aria-disabled')).toBe('true')
    await click(main(container))
    expect(answerPassphrase).not.toHaveBeenCalled()
    type(second!, PHRASE)
    expect(main(container).getAttribute('aria-disabled')).toBeNull()
    await click(main(container))
    expect(answerPassphrase).toHaveBeenCalledTimes(1)
    expect(answerPassphrase).toHaveBeenCalledWith('pass-1', PHRASE)
    expect(fields(container).map((field) => field.value)).toEqual(['', ''])
  })

  it('keeps the button off for a phrase that is too short, even typed twice', async () => {
    const container = sheet()
    const [first, second] = fields(container)
    type(first!, 'courte')
    type(second!, 'courte')
    expect(main(container).getAttribute('aria-disabled')).toBe('true')
    await click(main(container))
    expect(answerPassphrase).not.toHaveBeenCalled()
  })

  it('answers an empty text for « Sans chiffrement »: no field, no warning, the button on', async () => {
    const container = sheet()
    await click(button(container, t('space-transfer.sans-chiffrement')))
    expect(fields(container)).toHaveLength(0)
    expect(container.textContent).not.toContain(t('space-transfer.sans-cette-phrase-le-fichier-ne-s-ouvre-plus'))
    expect(main(container).getAttribute('aria-disabled')).toBeNull()
    await click(main(container))
    expect(answerPassphrase).toHaveBeenCalledWith('pass-1', '')
  })

  it('gives up with « Annuler » and with Escape: the answer is null', async () => {
    const container = sheet()
    await click(button(container, t('passphrase-prompt.annuler')))
    expect(answerPassphrase).toHaveBeenLastCalledWith('pass-1', null)
    await settle(() => void container.querySelector('[role="dialog"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(answerPassphrase).toHaveBeenCalledTimes(2)
    expect(answerPassphrase).toHaveBeenLastCalledWith('pass-1', null)
  })

  it('is written in the language of the interface', () => {
    setLanguage('en')
    const container = sheet()
    for (const words of ['Encrypted', 'Not encrypted', 'Export…', 'Without this passphrase the file can’t be opened.']) expect(container.textContent, words).toContain(words)
  })
})
