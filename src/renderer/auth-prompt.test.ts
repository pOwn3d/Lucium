// @vitest-environment happy-dom
// The sign-in request of a server or a proxy (§ 10): the popover of the requests of a site, with its two fields. What it says, what Return, Escape
// and the buttons answer, and that what is typed goes only to the engine through `answerAuth`.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { AuthRequest } from '@shared/http-auth'
import { AUTH_LAYER, PERMISSION_ANCHOR, PERMISSION_LAYER } from '@shared/permissions'
import * as dom from './dom.test-support'
import { AuthPrompt } from './Panels'

const { click, installBridge, mount } = dom
type Mounted = dom.Mounted

let mounted: Mounted | null = null
let answerAuth: ReturnType<typeof vi.fn>

const server: AuthRequest = { id: 'auth-1', host: 'intranet.example', realm: 'Zone', scheme: 'basic', isProxy: false, secure: true }
const open = (request: AuthRequest = server): void => {
  mounted = mount(createElement(AuthPrompt, { request }))
}
const root = (): HTMLElement => mounted!.container.querySelector<HTMLElement>('.lu-popover')!
const user = (): HTMLInputElement => root().querySelector<HTMLInputElement>('input[name="username"]')!
const pass = (): HTMLInputElement => root().querySelector<HTMLInputElement>('input[name="password"]')!
const key = (target: EventTarget, name: string): void => act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })))
const buttons = (): HTMLButtonElement[] => [...root().querySelectorAll<HTMLButtonElement>('.lu-popover-foot .lu-btn')]

beforeEach(() => {
  setLanguage('fr')
  answerAuth = vi.fn()
  installBridge({ answerAuth })
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the sign-in popover', () => {
  it('names the site as a request does, with a key in its header, the two fields with their labels, and Annuler before Se connecter', () => {
    open()
    expect(root().querySelector('h2')?.textContent).toBe('intranet.example veut vous demander un identifiant')
    expect(root().classList.contains('wide')).toBe(true)
    // The title names the site: the sentence under it does not say it again.
    expect(root().querySelector('.lu-popover-help')?.textContent ?? '').not.toContain('intranet.example')
    expect([...root().querySelectorAll('label')].map((label) => label.textContent)).toEqual(['Nom d’utilisateur', 'Mot de passe'])
    expect(pass().type).toBe('password')
    expect(buttons().map((b) => b.textContent)).toEqual(['Annuler', 'Se connecter'])
    expect(document.activeElement).toBe(user())
  })

  it('names the proxy under its own title: a proxy is not a site that wants something', () => {
    open({ ...server, host: 'proxy.example:3128', isProxy: true })
    expect(root().querySelector('h2')?.textContent).toBe('Connexion au proxy')
  })

  it('is written in English and in Spanish', () => {
    for (const [language, title] of [['en', 'intranet.example wants to ask you to sign in'], ['es', 'intranet.example quiere pedirte que inicies sesión']] as const) {
      setLanguage(language)
      try {
        open()
        expect(root().querySelector('h2')?.textContent).toBe(title)
        mounted!.unmount()
        mounted = null
      } finally {
        setLanguage('fr')
      }
    }
  })

  it('warns of a connection that is not encrypted, with its words and its icon, and says nothing on a secure one', () => {
    open()
    expect(root().querySelector('.lu-banner')).toBeNull()
    mounted!.unmount()
    open({ ...server, secure: false })
    expect(root().querySelector('.lu-banner.attention')?.textContent).toContain('n’est pas chiffrée')
  })

  it('answers what was typed from Return in a field or from "Se connecter", and nothing else', async () => {
    open()
    dom.type(user(), 'camille')
    dom.type(pass(), 'à-ne-jamais-garder')
    key(pass(), 'Enter')
    expect(answerAuth).toHaveBeenLastCalledWith('auth-1', { username: 'camille', password: 'à-ne-jamais-garder' })
    await click(buttons()[1]!)
    expect(answerAuth).toHaveBeenCalledTimes(2)
  })

  it('refuses from Escape, from "Annuler" and from a click outside the popover', async () => {
    open()
    key(window, 'Escape')
    expect(answerAuth).toHaveBeenLastCalledWith('auth-1', null)
    await click(buttons()[0]!)
    expect(answerAuth).toHaveBeenLastCalledWith('auth-1', null)
    act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    expect(answerAuth).toHaveBeenCalledTimes(3)
    expect(answerAuth.mock.calls.every(([, answer]) => answer === null)).toBe(true)
  })

  it('does not answer a key that confirms a composition (an accent, a kana)', () => {
    open()
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    Object.defineProperty(event, 'isComposing', { value: true })
    act(() => void user().dispatchEvent(event))
    expect(answerAuth).not.toHaveBeenCalled()
  })
})

describe('the layer of a sign-in', () => {
  // The popover hangs from the foot of the toolbar like a permission: the layer is as wide, taller for its two fields, and the anchor is the same strip.
  it('is as wide as the layer of a permission and taller, and hangs from the same strip', () => {
    expect(AUTH_LAYER.width).toBe(PERMISSION_LAYER.width)
    expect(AUTH_LAYER.height).toBeGreaterThan(PERMISSION_LAYER.height)
    expect(PERMISSION_ANCHOR.width).toBe(AUTH_LAYER.width)
  })
})
