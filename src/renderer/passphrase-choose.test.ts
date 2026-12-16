// @vitest-environment happy-dom
// The dialog of a phrase being chosen, in a document: it answers only once the phrase is long enough, on the button and on Return; Escape gives up.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { click, mount, type Mounted } from './dom.test-support'
import { PassphrasePrompt } from './PassphrasePrompt'

const answerPassphrase = vi.hoisted(() => vi.fn())
vi.mock('./api', () => ({ api: () => ({ answerPassphrase }), useSnapshot: () => null }))

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  answerPassphrase.mockClear()
})

function open(minimum?: number) {
  mounted = mount(createElement(PassphrasePrompt, { request: { id: 'p1', title: 'Phrase secrète', message: 'Choisissez.', ...(minimum ? { minimum } : {}) } }))
  const field = mounted.container.querySelector<HTMLInputElement>('input[name="passphrase"]')!
  const type = (value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(field, value)
      field.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
  const press = (key: string) => act(() => void field.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
  const confirm = () => mounted!.container.querySelector<HTMLButtonElement>('button[data-action="confirm"]')!
  return { field, type, press, confirm }
}

describe('the dialog of a phrase being chosen', () => {
  it('has the focus in the field, and answers nothing below the minimum', async () => {
    const { field, type, press, confirm } = open(12)
    expect(document.activeElement).toBe(field)
    type('onze lettre')
    press('Enter')
    await click(confirm())
    expect(answerPassphrase).not.toHaveBeenCalled()
    type('douze lettres')
    press('Enter')
    expect(answerPassphrase).toHaveBeenCalledWith('p1', 'douze lettres')
  })

  it('takes any phrase of an existing file, and gives up on Escape', () => {
    const { type, press } = open()
    type('a')
    press('Enter')
    expect(answerPassphrase).toHaveBeenLastCalledWith('p1', 'a')
    press('Escape')
    expect(answerPassphrase).toHaveBeenLastCalledWith('p1', null)
  })
})
