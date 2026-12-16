// @vitest-environment happy-dom
// The messages (§ 4.9), mounted: the roles, the time that stops under the pointer, the action and the cross, and where the stack sits.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ui from './ui.css?raw'
import { t } from '@shared/i18n'
import { Messages } from './Messages'
import { Icon } from './Icon'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Message } from '@shared/message-queue'

vi.mock('../api', () => ({ api: () => ({ tooltip: () => undefined }) }))

let host: HTMLElement
let root: Root
const dismiss = vi.fn<(id: number) => void>()
const action = vi.fn<(id: number, second?: boolean) => void>()
const held = vi.fn<(id: number, held: boolean) => void>()

beforeEach(() => {
  vi.useFakeTimers()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  dismiss.mockReset()
  action.mockReset()
  held.mockReset()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

const show = (messages: Message[]): void => act(() => root.render(createElement(Messages, { messages, onDismiss: dismiss, onAction: action, closeLabel: 'Fermer' })))
/** The notice of the window: its clock is the shell's, the rows only say when they are held (renderer/messages.tsx). */
const showKept = (messages: Message[]): void => act(() => root.render(createElement(Messages, { messages, onDismiss: dismiss, onAction: action, onHold: held, closeLabel: 'Fermer' })))
const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))
const rows = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>('.lu-message')]

describe('the messages', () => {
  it('say their text, announce a failure at once and the others politely', () => {
    show([{ id: 1, text: 'Onglet archivé' }, { id: 2, text: 'Échec de la copie', failure: true }])
    expect(rows().map((one) => one.getAttribute('role'))).toEqual(['status', 'alert'])
    expect(rows()[0]!.textContent).toContain('Onglet archivé')
  })

  it('leave after five seconds, ten with an action', () => {
    show([{ id: 1, text: 'Copié' }, { id: 2, text: 'Onglet archivé', action: 'Annuler' }])
    wait(4999)
    expect(dismiss).not.toHaveBeenCalled()
    wait(1)
    expect(dismiss.mock.calls).toEqual([[1]])
    wait(5000)
    expect(dismiss.mock.calls).toEqual([[1], [2]])
  })

  it('show a confirmation with a check and nothing to press, and keep the cross of a message with a button', () => {
    show([
      { id: 1, text: 'Lien copié', done: true },
      { id: 2, text: 'Onglet archivé', done: true, action: 'Annuler' }
    ])
    expect(rows()[0]!.querySelector('.lu-message-done')).not.toBeNull()
    expect(rows()[0]!.querySelector('button')).toBeNull()
    expect(rows()[1]!.querySelector('.lu-message-done')).toBeNull()
    expect(rows()[1]!.querySelector('.lu-message-close')).not.toBeNull()
  })

  it('wait while the pointer is on them, and go on with the time they had left', () => {
    show([{ id: 1, text: 'Copié' }])
    wait(3000)
    act(() => void rows()[0]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    act(() => void rows()[0]!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })))
    wait(0)
    // The pointer left: two seconds are left, not five.
    wait(1999)
    expect(dismiss).not.toHaveBeenCalled()
    wait(1)
    expect(dismiss).toHaveBeenCalledWith(1)
  })

  // The time must really stop (§ 4.9): a pointer that only passes through changes nothing, so these let the clock run while it is held. Without the hold
  // on the row (`{...hold}` of Messages.tsx) the message would be gone after five seconds, under the pointer or the focus.
  it('stay as long as the pointer is on them, whatever time passes, then leave after the time they had left', () => {
    show([{ id: 1, text: 'Copié' }])
    wait(3000)
    act(() => void rows()[0]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    wait(60_000)
    expect(dismiss).not.toHaveBeenCalled()
    expect(rows()).toHaveLength(1)
    act(() => void rows()[0]!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })))
    wait(1999)
    expect(dismiss).not.toHaveBeenCalled()
    wait(1)
    expect(dismiss.mock.calls).toEqual([[1]])
  })

  it('stay as long as the focus is on them, whatever time passes, then leave after the time they had left', () => {
    show([{ id: 2, text: 'Copié' }])
    wait(4000)
    act(() => void rows()[0]!.dispatchEvent(new FocusEvent('focusin', { bubbles: true })))
    wait(60_000)
    expect(dismiss).not.toHaveBeenCalled()
    act(() => void rows()[0]!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null })))
    wait(999)
    expect(dismiss).not.toHaveBeenCalled()
    wait(1)
    expect(dismiss.mock.calls).toEqual([[2]])
  })

  it('wait for the pointer and the focus both to be gone', () => {
    show([{ id: 3, text: 'Copié' }])
    act(() => void rows()[0]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    act(() => void rows()[0]!.dispatchEvent(new FocusEvent('focusin', { bubbles: true })))
    act(() => void rows()[0]!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })))
    wait(60_000)
    expect(dismiss).not.toHaveBeenCalled()
    act(() => void rows()[0]!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null })))
    wait(5000)
    expect(dismiss.mock.calls).toEqual([[3]])
  })

  it('answer the button, and the cross by the name it was given', () => {
    show([{ id: 7, text: 'Onglet archivé', action: 'Annuler' }])
    act(() => rows()[0]!.querySelector<HTMLButtonElement>('.lu-message-action')!.click())
    expect(action).toHaveBeenCalledWith(7)
    const cross = rows()[0]!.querySelector<HTMLButtonElement>('.lu-message-close')!
    expect(cross.getAttribute('aria-label')).toBe('Fermer')
    act(() => cross.click())
    expect(dismiss).toHaveBeenCalledWith(7)
  })

  it('close on Escape', () => {
    show([{ id: 3, text: 'Copié' }])
    act(() => void rows()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(dismiss).toHaveBeenCalledWith(3)
  })
})

describe('the notice of the window, whose clock is the shell\'s', () => {
  it('runs no clock of its own: it stays as long as the shell keeps it', () => {
    showKept([{ id: 1, text: 'Onglet archivé', action: 'Annuler' }])
    wait(60_000)
    expect(dismiss).not.toHaveBeenCalled()
    expect(rows()).toHaveLength(1)
  })

  it('tells the shell when the pointer, then the focus, hold it and let it go, the two apart', () => {
    showKept([{ id: 7, text: 'Copié' }])
    act(() => void rows()[0]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    expect(held).toHaveBeenLastCalledWith(7, true)
    act(() => void rows()[0]!.dispatchEvent(new FocusEvent('focusin', { bubbles: true })))
    act(() => void rows()[0]!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })))
    expect(held).toHaveBeenCalledTimes(1)
    act(() => void rows()[0]!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null })))
    expect(held).toHaveBeenLastCalledWith(7, false)
  })

  it('draws both buttons, and answers the second one with `second`', () => {
    showKept([{ id: 7, text: 'Lu plus tard', action: 'Annuler', second: 'Ouvrir la liste' }])
    const buttons = [...rows()[0]!.querySelectorAll<HTMLButtonElement>('.lu-message-action')]
    expect(buttons.map((one) => one.textContent)).toEqual(['Annuler', 'Ouvrir la liste'])
    act(() => buttons[1]!.click())
    expect(action).toHaveBeenCalledWith(7, true)
  })

  it('draws the second action as the cross when the notice says so: one button, the cross named by its words, answering with the second action', () => {
    showKept([{ id: 8, text: 'Rendu sans carte graphique', action: 'Relancer', second: 'Ne plus me le dire', secondAsCross: true }])
    expect([...rows()[0]!.querySelectorAll('.lu-message-action')].map((one) => one.textContent)).toEqual(['Relancer'])
    const cross = rows()[0]!.querySelector<HTMLButtonElement>('.lu-message-close')!
    expect(cross.getAttribute('aria-label')).toBe('Ne plus me le dire')
    act(() => cross.click())
    expect(action).toHaveBeenCalledWith(8, true)
    expect(dismiss).not.toHaveBeenCalled()
  })

  it('says how far a job is by a line under the words, and names the row by the whole sentence when the line was cut', () => {
    showKept([{ id: 9, text: 'Actualisation des onglets…', full: 'Actualisation des onglets en cours dans tous les espaces de cette fenêtre', progress: { done: 1, total: 4 } }])
    expect(rows()[0]!.querySelector<HTMLElement>('.lu-message-progress')!.style.getPropertyValue('--lu-progress')).toBe('0.25')
    expect(rows()[0]!.getAttribute('aria-label')).toBe('Actualisation des onglets en cours dans tous les espaces de cette fenêtre')
  })
})

describe('the place of the stack', () => {
  const rule = (selector: string): string => new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`).exec(ui.replace(/\/\*[\s\S]*?\*\//g, ''))![1]!

  it('is the middle of the foot of the page area, 16 px from the edge, never over the sidebar', () => {
    const body = rule('.lu-messages')
    expect(body).toMatch(/left:\s*var\(--page-l, 0px\)/)
    expect(body).toMatch(/right:\s*var\(--page-r, 0px\)/)
    expect(body).toMatch(/margin:\s*0 auto/)
    expect(body).toMatch(/bottom:\s*16px/)
  })

  it('is a 40 px line on the ground of the notices, which never wraps', () => {
    const body = rule('.lu-message')
    expect(body).toMatch(/height:\s*40px/)
    expect(body).toMatch(/background:\s*var\(--avis\)/)
    expect(body).toMatch(/color:\s*var\(--avis-texte\)/)
    expect(rule('.lu-message-text')).toMatch(/white-space:\s*nowrap/)
  })
})

describe('a card that others wait behind (board B15)', () => {
  const next = vi.fn<(id: number) => void>()
  const later = vi.fn<(id: number) => void>()
  const card = (extra: Partial<Message> = {}): Message => ({ id: 7, text: 'Titre', body: 'Détail', action: 'Voir', waiting: { current: 1, total: 2 }, ...extra })
  const render = (message: Message): void => act(() => root.render(createElement(Messages, { messages: [message], onDismiss: dismiss, onAction: action, onNext: next, onLater: later, closeLabel: 'Fermer' })))
  const button = (label: string): HTMLButtonElement | undefined => [...host.querySelectorAll('button')].find((one) => one.textContent === label)

  it('says where it stands and hands « Message suivant » and « Plus tard » its number', () => {
    render(card())
    expect(host.textContent).toContain(t('messages.position', { current: 1, total: 2 }))
    act(() => button(t('messages.suivant'))!.click())
    act(() => button(t('messages.plus-tard'))!.click())
    expect(next).toHaveBeenCalledWith(7)
    expect(later).toHaveBeenCalledWith(7)
  })

  it('has no count when it is alone, and keeps its own second button in place of « Plus tard »', () => {
    render(card({ waiting: undefined, second: 'Non merci' }))
    expect(button(t('messages.suivant'))).toBeUndefined()
    expect(button(t('messages.plus-tard'))).toBeUndefined()
    expect(button('Non merci')).toBeDefined()
  })

  it('turns amber with the sign of a warning, a line of the foot too', () => {
    render(card({ attention: true }))
    expect(host.querySelector('.lu-message.card.attention')).not.toBeNull()
    show([{ id: 8, text: 'Fenêtre bloquée', attention: true }, { id: 9, text: 'Copié' }])
    expect(rows().map((one) => one.querySelector('.lu-message-warning') !== null)).toEqual([true, false])
  })
})

describe('the mark of a card that warns (board B15)', () => {
  it('is the sign of a warning, not that of an information', () => {
    const mark = (attention: boolean): string => {
      show([{ id: attention ? 31 : 32, text: 'Fenêtre bloquée', body: 'Détail', attention }])
      return host.querySelector('.lu-message-mark')!.innerHTML
    }
    const drawn = (name: 'danger' | 'info'): string => renderToStaticMarkup(createElement(Icon, { name }))
    expect(mark(true)).toBe(drawn('danger'))
    expect(mark(false)).toBe(drawn('info'))
  })
})
