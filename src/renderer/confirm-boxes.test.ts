// The boxes of the interface that ask before something is erased: "Annuler" is the default button, the one that has the focus when the box
// opens. Rendered to markup (no window), as settings-r11.test.ts does: what is checked is what the person would find on screen.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ArcDialog } from './ArcDialog'
import { ConfirmActions } from './ConfirmActions'
import { listenReviewKeys } from './ExtensionReview'
import extensionReviewSource from './ExtensionReview.tsx?raw'
import { focusNextIn } from './templates/useFocusScope'

const noop = () => undefined
const box = (props: { danger?: boolean; items?: string[] } = {}): string =>
  renderToStaticMarkup(createElement(ArcDialog, { title: 'Supprimer ?', message: 'Irréversible.', confirmLabel: 'Supprimer', onCancel: noop, onConfirm: noop, ...props }))

/** The opening tag of the button of this action. */
const actionTag = (markup: string, action: 'cancel' | 'confirm'): string => {
  const found = new RegExp(`<button[^>]*data-action="${action}"[^>]*>`).exec(markup)
  if (!found) throw new Error(`no ${action} button in ${markup}`)
  return found[0]
}

describe('ArcDialog', () => {
  it('is the shared dialog of the interface, not a box of its own', () => {
    const markup = box()
    expect(markup).toContain('lu-dialog')
    expect(markup).toContain('lu-scrim')
    expect(markup).not.toContain('adlg')
  })

  it('opens on "Annuler" when it erases or deletes (the default), so that Return keeps things', () => {
    const markup = box()
    expect(actionTag(markup, 'cancel')).toContain('data-autofocus')
    expect(actionTag(markup, 'confirm')).not.toContain('data-autofocus')
    expect(actionTag(markup, 'confirm')).toContain('danger')
  })

  it('writes no key on the buttons', () => {
    expect(box()).not.toContain('<kbd>')
  })

  it('opens on the confirmation when the question costs nothing', () => {
    const markup = box({ danger: false })
    expect(actionTag(markup, 'confirm')).toContain('data-autofocus')
    expect(actionTag(markup, 'cancel')).not.toContain('data-autofocus')
    expect(actionTag(markup, 'confirm')).toContain('primary')
  })

  it('lists what it will erase under the message', () => {
    const markup = box({ items: ['Travail', 'Clients'] })
    expect(markup).toMatch(/<ul class="lu-dialog-items"><li[^>]*>Travail<\/li><li[^>]*>Clients<\/li><\/ul>/)
    expect(box()).not.toContain('lu-dialog-items')
    expect(box({ items: [] })).not.toContain('lu-dialog-items')
  })

  it('reads "Cancel" in English by default', async () => {
    const { setLanguage } = await import('@shared/i18n')
    setLanguage('en')
    try {
      expect(box()).toContain('>Cancel</button>')
    } finally {
      setLanguage('fr')
    }
  })
})

describe('Tab in a confirmation box', () => {
  // The box as the handler finds it: its two buttons, in the order of the document. A control of the host under the dimmed layer is not one of them.
  const part = (name: string) => ({ name, hidden: false, getAttribute: () => null, focus: () => void focused.push(name) })
  const focused: string[] = []
  const cancel = part('cancel')
  const confirm = part('confirm')
  const under = part('a switch of the settings, under the layer')
  const root = { querySelectorAll: () => [cancel, confirm] } as unknown as HTMLElement
  const tab = (from: unknown, backwards = false) => (focusNextIn(root, from as Element | null, backwards) as unknown as { name: string } | null)?.name

  it('goes round the two buttons, both ways', () => {
    expect(tab(cancel)).toBe('confirm')
    expect(tab(confirm)).toBe('cancel')
    expect(tab(cancel, true)).toBe('confirm')
    expect(tab(confirm, true)).toBe('cancel')
  })

  it('comes back into the box when the focus was under the dimmed layer or nowhere, and gives the focus for real', () => {
    focused.length = 0
    expect(tab(under)).toBe('cancel')
    expect(tab(under, true)).toBe('confirm')
    expect(tab(null)).toBe('cancel')
    expect(focused).toEqual(['cancel', 'confirm', 'cancel'])
  })

  it('answers null for a box with nothing to focus', () => {
    expect(focusNextIn({ querySelectorAll: () => [] } as unknown as HTMLElement, null, false)).toBeNull()
  })
})

describe('the keys of the sheet that reviews an extension (aria-modal)', () => {
  const part = (name: string) => ({ name, hidden: false, getAttribute: () => null, focus: () => void focused.push(name) })
  const focused: string[] = []
  const cancel = part('cancel')
  const confirm = part('confirm')
  const under = part('a button of the toolbar, under the dimmed layer')
  const box = { querySelectorAll: () => [cancel, confirm] } as unknown as HTMLElement

  /** The sheet open over a window whose focus is on `active`: what a key does, and whether it was taken from what lies below. */
  function open(active: unknown, withBox = true) {
    const listeners: Array<{ listener: (event: never) => void; capture: boolean }> = []
    let refused = 0
    const close = listenReviewKeys(
      { addEventListener: (_type, listener, capture) => void listeners.push({ listener: listener as never, capture }), removeEventListener: (_type, listener) => void listeners.splice(listeners.findIndex((kept) => kept.listener === (listener as never)), 1) },
      { box: () => (withBox ? box : null), active: () => active as Element | null, refuse: () => void refused++ }
    )
    const press = (key: string, shiftKey = false) => {
      const event = { key, repeat: false, shiftKey, prevented: 0, stopped: 0, preventDefault: () => void event.prevented++, stopImmediatePropagation: () => void event.stopped++ }
      for (const { listener } of [...listeners]) listener(event as never)
      return { taken: event.prevented === 1 && event.stopped === 1, untouched: event.prevented === 0 && event.stopped === 0 }
    }
    return { listeners, press, close, refused: () => refused }
  }

  it('hears the keys on the window before anything below it, and lets go when the sheet closes', () => {
    const sheet = open(cancel)
    expect(sheet.listeners.map((kept) => kept.capture)).toEqual([true])
    sheet.close()
    expect(sheet.listeners).toEqual([])
  })

  it('keeps Tab inside the sheet: round its two buttons, both ways, and never to a control of the host', () => {
    focused.length = 0
    expect(open(cancel).press('Tab').taken).toBe(true)
    expect(open(confirm).press('Tab').taken).toBe(true)
    expect(open(cancel).press('Tab', true).taken).toBe(true)
    expect(focused).toEqual(['confirm', 'cancel', 'confirm'])
  })

  it('brings the focus back into the sheet when it was under the dimmed layer, or nowhere', () => {
    focused.length = 0
    expect(open(under).press('Tab').taken).toBe(true)
    expect(open(under).press('Tab', true).taken).toBe(true)
    expect(open(null).press('Tab').taken).toBe(true)
    expect(focused).toEqual(['cancel', 'confirm', 'cancel'])
  })

  it('still takes Tab from the host while the sheet has no box yet', () => {
    focused.length = 0
    expect(open(under, false).press('Tab').taken).toBe(true)
    expect(focused).toEqual([])
  })

  it('refuses on Escape, and leaves every other key alone: Return presses the button that has the focus', () => {
    const sheet = open(confirm)
    expect(sheet.press('Escape').taken).toBe(true)
    expect(sheet.refused()).toBe(1)
    for (const key of ['Enter', ' ', 'a', 'ArrowDown']) expect(sheet.press(key).untouched, key).toBe(true)
    expect(sheet.refused()).toBe(1)
  })

  it('is what the sheet listens with, on its own box', () => {
    // The sheet is the one of the new interface (role "dialog", modal): the keys go round the whole of it, its foot included.
    expect(extensionReviewSource).toContain("useEffect(() => listenReviewKeys(window, { box: () => mark.current?.closest<HTMLElement>('.lu-sheet') ?? null, active: () => document.activeElement,")
    expect(extensionReviewSource).toMatch(/<Sheet\s+width=\{460\}\s+name="extension-review"/)
  })
})

/** The opening tag of the first button whose class list holds `className`. */
const buttonTag = (markup: string, className: string): string => {
  const found = new RegExp(`<button[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`).exec(markup)
  if (!found) throw new Error(`no button of class ${className} in ${markup}`)
  return found[0]
}

describe('ConfirmActions (the clearing panels)', () => {
  const actions = renderToStaticMarkup(createElement(ConfirmActions, { cancelLabel: 'Annuler', cancelClass: 'sitedata-cancel', confirmLabel: 'Effacer', confirmClass: 'sitedata-clear', onCancel: noop, onConfirm: noop }))

  it('puts the focus on "Annuler", not on the button that erases', () => {
    expect(buttonTag(actions, 'sitedata-cancel')).toContain('autofocus')
    expect(buttonTag(actions, 'sitedata-clear')).not.toContain('autofocus')
  })

  it('keeps the classes the stylesheet and the engine tests reach the buttons by, and the order Annuler then Effacer', () => {
    expect(buttonTag(actions, 'sitedata-clear')).toContain('primary')
    expect(actions.indexOf('Annuler')).toBeLessThan(actions.indexOf('Effacer'))
  })

  it('greys the red button while it cannot act', () => {
    const busy = renderToStaticMarkup(createElement(ConfirmActions, { cancelLabel: 'Annuler', confirmLabel: 'Nettoyer', confirmClass: 'sitedata-clear', confirmDisabled: true, onCancel: noop, onConfirm: noop }))
    expect(buttonTag(busy, 'sitedata-clear')).toContain('disabled')
    expect(buttonTag(busy, 'button')).not.toContain('disabled')
  })
})
