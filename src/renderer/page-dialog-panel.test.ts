// @vitest-environment happy-dom
// The box of a page's alert(), confirm() and prompt(), drawn in a real document (§ 4.8): what it says, which button has the keyboard when it opens, and
// what each key and button answers. The main process gives the page what it returns (shared/page-dialog.ts, `answerReplyOf`).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frenchSpaces } from '@shared/french-typography'
import { setLanguage } from '@shared/i18n'
import type { DialogRequest, PageDialogKind } from '@shared/page-dialog'
import { click, installBridge, mount, type Mounted } from './dom.test-support'
import { PromptDialog } from './Panels'

let mounted: Mounted | null = null
let answerDialog: ReturnType<typeof vi.fn>

const request = (kind: PageDialogKind, offerSuppress = false, message = 'Vider le panier ?'): DialogRequest => ({ id: `dialog-${kind}`, kind, host: 'boutique.example', message, defaultValue: kind === 'prompt' ? 'défaut' : '', offerSuppress })
const open = (kind: PageDialogKind, offerSuppress = false, message?: string): void => {
  mounted = mount(createElement(PromptDialog, { request: request(kind, offerSuppress, message) }))
}
const box = (): HTMLElement => mounted!.container.querySelector<HTMLElement>('[data-page-dialog]')!
/** Who asks, above the text of the page. */
const from = (): string | undefined => box().querySelector('.lu-dialog-from')?.textContent ?? undefined
/** The text of the page: the title of the dialog. */
const text = (): string => box().querySelector('.lu-dialog h2')?.textContent ?? ''
const buttons = (): string[] => [...box().querySelectorAll('.lu-dialog footer .lu-btn')].map((button) => button.textContent ?? '')
const okButton = (): HTMLButtonElement => box().querySelector<HTMLButtonElement>('.lu-dialog footer .lu-btn.primary')!
const cancelButton = (): HTMLButtonElement => box().querySelector<HTMLButtonElement>('.lu-dialog footer .lu-btn:not(.primary)')!
const field = (): HTMLInputElement | null => box().querySelector<HTMLInputElement>('input[name="value"]')
const key = (target: EventTarget, name: string): void => act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })))
/** Return held down: a repeat of the key. Answers whether the box kept its default (a button is pressed on what follows the key, unless it is prevented). */
const heldReturn = (target: EventTarget): boolean => {
  const event = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true })
  act(() => void target.dispatchEvent(event))
  return !event.defaultPrevented
}

beforeEach(() => {
  setLanguage('fr')
  answerDialog = vi.fn()
  installBridge({ answerDialog })
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the box of confirm()', () => {
  it('says which site asks above the text of the page, and has Annuler and OK (no key drawn in them), with the keyboard on OK', () => {
    open('confirm')
    expect(from()).toBe(frenchSpaces('boutique.example demande :'))
    expect(text()).toBe('Vider le panier ?')
    expect(field()).toBeNull()
    expect(buttons()).toEqual(['Annuler', 'OK'])
    expect(document.activeElement).toBe(okButton())
    expect(box().querySelector('[role="alertdialog"]')).not.toBeNull()
    // The line of who asks comes first: the text of the page is not taken for the site's own words.
    expect(box().querySelector('.lu-dialog-from')!.compareDocumentPosition(box().querySelector('.lu-dialog h2')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('answers OK (a string, which the page reads as true) from Return or from OK', async () => {
    open('confirm')
    key(box().querySelector('.lu-dialog h2')!, 'Enter')
    expect(answerDialog).toHaveBeenLastCalledWith('dialog-confirm', { value: '', suppress: false })
    await click(okButton())
    expect(answerDialog).toHaveBeenLastCalledWith('dialog-confirm', { value: '', suppress: false })
  })

  it('answers a cancel (null, which the page reads as false) from Escape or from Annuler', async () => {
    open('confirm')
    key(window, 'Escape')
    expect(answerDialog).toHaveBeenLastCalledWith('dialog-confirm', { value: null, suppress: false })
    await click(cancelButton())
    expect(answerDialog).toHaveBeenLastCalledWith('dialog-confirm', { value: null, suppress: false })
    expect(answerDialog).toHaveBeenCalledTimes(2)
  })

  it('carries the box that stops the page, ticked, with either answer', async () => {
    open('confirm', true)
    await click(box().querySelector('.lu-check input')!)
    key(window, 'Escape')
    expect(answerDialog).toHaveBeenLastCalledWith('dialog-confirm', { value: null, suppress: true })
  })

  it('does not offer to stop the page before the page has asked more than once', () => {
    open('confirm')
    expect(box().querySelector('.lu-check')).toBeNull()
  })
})

describe('the box of alert()', () => {
  it('has OK alone, with the keyboard on it, and says which site asks', () => {
    open('alert')
    expect(buttons()).toEqual(['OK'])
    expect(document.activeElement).toBe(okButton())
    expect(from()).toBe(frenchSpaces('boutique.example demande :'))
  })

  it('closes with Return, OK or Escape (the page gets nothing back either way)', async () => {
    open('alert')
    key(box().querySelector('.lu-dialog h2')!, 'Enter')
    await click(okButton())
    key(window, 'Escape')
    expect(answerDialog.mock.calls).toEqual([
      ['dialog-alert', { value: '', suppress: false }],
      ['dialog-alert', { value: '', suppress: false }],
      ['dialog-alert', { value: null, suppress: false }]
    ])
  })

  it('shows the text of the page as it is written: markup stays text, lines stay lines', () => {
    open('alert', false, '<img src=x onerror="alert(1)">\nsecond ligne')
    expect(box().querySelector('img')).toBeNull()
    expect(text()).toBe('<img src=x onerror="alert(1)">\nsecond ligne')
  })
})

describe('the box of prompt()', () => {
  it('keeps its field, labelled by the text of the page, with the default value and the keyboard in it, and answers the text typed', () => {
    open('prompt')
    expect(field()!.value).toBe('défaut')
    expect(document.activeElement).toBe(field())
    expect(from()).toBe(frenchSpaces('boutique.example demande :'))
    expect(box().querySelector('label')?.textContent).toBe('Vider le panier ?')
    expect(buttons()).toEqual(['Annuler', 'OK'])
    key(field()!, 'Enter')
    expect(answerDialog).toHaveBeenLastCalledWith('dialog-prompt', { value: 'défaut', suppress: false })
  })

  it('a page that writes no text: the line of who asks is the title, and the field is named by it', () => {
    open('prompt', false, '')
    expect(from()).toBeUndefined()
    expect(text()).toBe(frenchSpaces('boutique.example demande :'))
    expect(box().querySelector('label')?.textContent).toBe(frenchSpaces('boutique.example demande :'))
  })
})

describe('Return held down', () => {
  it('answers none of the three boxes, on the button with the keyboard, in the field or elsewhere; a new press does', () => {
    for (const kind of ['alert', 'confirm', 'prompt'] as const) {
      open(kind)
      // Where the keyboard is when the box opens (OK, or the field of prompt()), and anywhere else in the box.
      const focused = document.activeElement!
      expect(heldReturn(focused), `${kind}: the button keeps its default`).toBe(false)
      expect(heldReturn(box().querySelector('.lu-dialog h2')!)).toBe(false)
      expect(answerDialog, kind).not.toHaveBeenCalled()
      key(box().querySelector('.lu-dialog h2')!, 'Enter')
      expect(answerDialog, kind).toHaveBeenCalledTimes(1)
      answerDialog.mockClear()
      mounted!.unmount()
      mounted = null
    }
  })
})

describe('in English and in Spanish', () => {
  it('reads « asks » above the text of the page for the three boxes', () => {
    for (const [language, line] of [['en', 'boutique.example asks:'], ['es', 'boutique.example pregunta:']] as const) {
      setLanguage(language)
      try {
        for (const kind of ['alert', 'confirm', 'prompt'] as const) {
          open(kind)
          expect(from(), `${language} ${kind}`).toBe(line)
          mounted!.unmount()
          mounted = null
        }
      } finally {
        setLanguage('fr')
      }
    }
  })

  it('keeps « OK » and « Annuler » as the web writes them: Cancel in English', () => {
    setLanguage('en')
    try {
      open('confirm')
      expect(buttons()).toEqual(['Cancel', 'OK'])
    } finally {
      setLanguage('fr')
    }
  })
})
