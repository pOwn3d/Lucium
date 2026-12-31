// The security check rendered to markup (no window): the lines it was given, area by area, with where each is set, and nothing on it that writes.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { ENGINE_RELEASE } from '@shared/engine-date'
import { defaultSettings } from '@shared/model'
import { elementsOf } from './render.test-support'
import { CheckUpdatesButton, SecurityCheck } from './SecurityCheck'

const snapshot = (settings: Partial<ReturnType<typeof defaultSettings>> = {}, extensions: UiSnapshot['extensions'] = []): UiSnapshot =>
  ({ state: { settings: { ...defaultSettings(), ...settings }, sitePermissions: { 'https://a.example': { media: 'allow' } } }, extensions, engine: { name: 'Electron', version: ENGINE_RELEASE.electron, chromium: '150.0' } }) as unknown as UiSnapshot

const render = (over: Parameters<typeof snapshot>[0] = {}, extensions: UiSnapshot['extensions'] = []): string => renderToStaticMarkup(createElement(SecurityCheck, { snapshot: snapshot(over, extensions) }))

beforeEach(() => vi.stubGlobal('window', { lucium: {} }))
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

describe('the security check page', () => {
  it('draws the five areas in order, each with its lines and the status of each', () => {
    const html = render({ passwordManager: true }, [{ id: 'x', name: 'X', version: '1', profileId: 'default', source: 'unpacked', enabled: true }])
    const at = ['Extensions', 'Autorisations des sites', 'Protection', 'Mises à jour', 'Coffre de mots de passe'].map((title) => html.indexOf(`>${title}<`))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(html).toContain('1 extension vient d’un dossier')
    expect(html).toContain('1 site peut utiliser la caméra')
    expect(html).toContain('check-status check')
    expect(html).toContain('À relire')
    expect(html).toContain('Moteur du navigateur')
  })

  it('says where a line is set, with the path of the window', () => {
    expect(render({ httpsUpgrade: false })).toMatch(/Où le régler.{1,3}Réglages › Vie privée et sécurité › Plus de réglages › Pistage et HTTPS</)
  })

  it('leaves out an area that has nothing to say (no vault line while the password manager is off is still a line: it says it is off)', () => {
    expect(render({ passwordManager: false })).toContain('Le gestionnaire de mots de passe est désactivé.')
  })

  it('offers the look for a newer version on the engine line, and not where this copy cannot make one', () => {
    expect(render()).toContain('>Rechercher les mises à jour</button>')
    for (const none of [{ updatesByStore: true }, { updatesByHand: true }]) {
      const html = renderToStaticMarkup(createElement(SecurityCheck, { snapshot: { ...snapshot(), ...none } as UiSnapshot }))
      expect(html, JSON.stringify(none)).toContain('Moteur du navigateur')
      expect(html, JSON.stringify(none)).not.toContain('Rechercher les mises à jour</button>')
    }
  })

  it('asks for that look on a click only', () => {
    const aboutCheckUpdates = vi.fn(() => Promise.resolve())
    vi.stubGlobal('window', { lucium: { aboutCheckUpdates } })
    const button = elementsOf(createElement(CheckUpdatesButton)).find((element) => element.type === 'button')!
    expect(aboutCheckUpdates).not.toHaveBeenCalled()
    ;(button.props['onClick'] as () => void)()
    expect(aboutCheckUpdates).toHaveBeenCalledTimes(1)
  })

  it('logs a look that fails', async () => {
    const failure = new Error('no answer')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.stubGlobal('window', { lucium: { aboutCheckUpdates: () => Promise.reject(failure) } })
    const button = elementsOf(createElement(CheckUpdatesButton)).find((element) => element.type === 'button')!
    ;(button.props['onClick'] as () => void)()
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith('[about] the update check of the security check failed:', failure))
    warn.mockRestore()
  })

  it('is read-only: no switch and no field, and its only buttons open a place or look for updates', () => {
    const html = render({ passwordManager: true })
    expect(html).not.toMatch(/<(input|select|textarea)/)
    const buttons = [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((match) => match[1])
    expect(buttons.length).toBeGreaterThan(0)
    expect(new Set(buttons)).toEqual(new Set(['Régler…', 'Rechercher les mises à jour']))
  })

  it('puts « Régler… » on every line worth a look and on no other', () => {
    const html = render({ passwordManager: true })
    expect([...html.matchAll(/>Régler…</g)]).toHaveLength([...html.matchAll(/check-status check/g)].length)
  })

  it('speaks English in an English interface', () => {
    setLanguage('en')
    const html = render()
    expect(html).toContain('Site permissions')
    expect(html).toContain('Worth a look')
  })
})
