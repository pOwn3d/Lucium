// @vitest-environment happy-dom
// The popover of the key of the address field: what it says of the login on offer, and what each of its buttons sends.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { CaptureView, PasswordRequest, PasswordsView } from '@shared/passwords'
import * as dom from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as object | null }))
vi.mock('./api', async (original) => ({ ...(await original<object>()), useSnapshot: () => holder.snapshot }))
const { PasswordOffer } = await import('./PasswordOffer')

const { click, installBridge, mount } = dom
let mounted: dom.Mounted | null = null
let calls: Array<PasswordRequest | 'close'>
let answer: () => Promise<unknown>

const anchor = { x: 400, y: 10, width: 24, height: 24 }
const capture: CaptureView = { kind: 'new', host: 'exemple.fr', username: 'ana@exemple.fr', offer: 7 }
const view = (vault: PasswordsView['vault'], shown: CaptureView | null = capture) => ({ ok: true, view: { enabled: true, vault, capture: shown } })

beforeEach(() => {
  setLanguage('fr')
  calls = []
  holder.snapshot = { passwordOffer: 'tab-1' }
  installBridge({
    passwords: (request: PasswordRequest) => (request.kind === 'status' ? answer() : (calls.push(request), Promise.resolve(view('unlocked', null)))),
    closeOverlay: () => void calls.push('close')
  })
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

const open = async (reply: () => Promise<unknown>): Promise<string> => {
  answer = reply
  mounted = mount(createElement(PasswordOffer, { anchor }))
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))))
  return mounted.container.textContent ?? ''
}
const buttons = () => [...mounted!.container.querySelectorAll<HTMLButtonElement>('.lu-popover-foot button')]

describe('the login on offer', () => {
  it('names the site and the account, and the time it is kept', async () => {
    const text = await open(async () => view('unlocked'))
    for (const words of ['Enregistrer le mot de passe pour exemple.fr', 'ana@exemple.fr', 'Gardé 3 minutes, puis oublié.']) expect(text).toContain(words)
    expect(buttons().map((button) => button.textContent)).toEqual(['Jamais pour ce site', 'Enregistrer'])
  })

  it.each([
    ['the vault is locked', view('locked'), 'Déverrouiller et enregistrer'],
    ['there is no vault yet', view('none'), 'Enregistrer…'],
    ['the account is known', view('unlocked', { ...capture, kind: 'update' }), 'Mettre à jour']
  ])('says what the button will do when %s', async (_name, reply, label) => {
    await open(async () => reply)
    expect(buttons().at(-1)!.textContent).toBe(label)
  })

  it.each([
    [1, 'save'],
    [0, 'refuse']
  ])('closes, then answers for that very login (button %i)', async (index, op) => {
    await open(async () => view('unlocked'))
    await click(buttons()[index]!)
    // In this order: an answer that opens the vault's panel must not see it closed behind it.
    expect(calls).toEqual(['close', { kind: 'capture', op, offer: 7 }])
  })

  it('closes when nothing is on offer any more', async () => {
    await open(async () => view('unlocked', null))
    expect(calls).toEqual(['close'])
  })

  it('closes when the three minutes are over', async () => {
    holder.snapshot = {}
    await open(async () => view('unlocked'))
    expect(calls).toEqual(['close'])
  })

  it('says that the offer could not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await open(() => Promise.reject(new Error('gone')))).toContain('n’a pas pu être lue')
  })
})
