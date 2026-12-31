// @vitest-environment happy-dom
// "Quitter cette page ?" (LeaveSheet.tsx) in the frame of the other sheets: what answers « stay » and what answers « leave ».

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { click, installBridge, mount, type Mounted } from './dom.test-support'
import { LeaveSheet } from './LeaveSheet'

let mounted: Mounted | null = null
let answers: ReturnType<typeof vi.fn>

const open = (): HTMLElement => (mounted = mount(createElement(LeaveSheet, { request: { id: 'leave-1', site: 'exemple.fr' } }))).container

beforeEach(() => {
  setLanguage('fr')
  answers = vi.fn()
  installBridge({ answerLeave: answers })
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('"Quitter cette page ?"', () => {
  it('has « Rester sur la page » as its default, focused, last on the right', () => {
    const root = open()
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.lu-sheet-foot button')]
    expect(buttons.map((one) => [one.dataset['action'], one.type])).toEqual([['cancel', 'button'], ['confirm', 'submit']])
    expect(document.activeElement).toBe(buttons[1])
  })

  it('is an alert dialog, read out with its sentence: the site, and what would be lost', () => {
    const sheet = open().querySelector('[data-sheet="leave"]')!
    expect(sheet.getAttribute('role')).toBe('alertdialog')
    const read = document.getElementById(sheet.getAttribute('aria-describedby') ?? '')
    expect(read?.textContent).toBe(t('engine.site-demande-une-confirmation-les-modifications-que-vous', { site: 'exemple.fr' }))
  })

  it('leaves on « Quitter la page » only; « Rester », Escape (wherever the focus is) and a click outside stay, each said once', async () => {
    const said = async (gesture: (root: HTMLElement) => void | Promise<void>): Promise<unknown[]> => {
      answers.mockClear()
      const root = open()
      await gesture(root)
      mounted?.unmount()
      mounted = null
      return answers.mock.calls
    }
    expect(await said((root) => click(root.querySelector<HTMLElement>('[data-action="cancel"]')!))).toEqual([['leave-1', true]])
    expect(await said((root) => click(root.querySelector<HTMLElement>('[data-action="confirm"]')!))).toEqual([['leave-1', false]])
    expect(await said(() => act(() => void document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))))).toEqual([['leave-1', false]])
    expect(await said((root) => act(() => void root.querySelector('.lu-scrim')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))))).toEqual([['leave-1', false]])
  })
})
