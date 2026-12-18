// @vitest-environment happy-dom
// A surface loads the catalogue of its language before its first frame, and before the first snapshot drawn in a language just chosen (root.tsx,
// api.ts). The registry is emptied, as in a page that has just been loaded.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CATALOGUES, setCatalogueLoader, setLanguage, t, type Catalogue, type Language } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { useSnapshot } from './api'
import { mountRoot } from './root'
import { fr } from '@shared/i18n-fr'
import { en } from '@shared/i18n-en'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const registry = CATALOGUES as Record<string, Catalogue>
const state = createInitialState({ now: 1, newId: () => 'id' })
const snapshotIn = (language: Language) => ({ state: { ...state, settings: { ...state.settings, interfaceTranslated: true, language } }, platform: 'darwin' })

let push: (snapshot: unknown) => void
let asked: Language[]
let arrive: () => void

function Page() {
  const snapshot = useSnapshot()
  return createElement('p', null, snapshot ? t('menu.annuler') : 'no snapshot')
}

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))))

beforeEach(() => {
  setLanguage('fr')
  Object.keys(registry).forEach((key) => delete registry[key])
  asked = []
  // Each catalogue arrives when the test says.
  setCatalogueLoader((language) => {
    asked.push(language)
    return new Promise((done) => (arrive = () => done(language === 'fr' ? fr : en)))
  })
  document.body.innerHTML = '<div id="root"></div>'
  ;(window as unknown as { lucium: unknown }).lucium = {
    getSnapshot: () => Promise.resolve(snapshotIn('en')),
    onSnapshot: (listener: (snapshot: unknown) => void) => ((push = listener), () => undefined)
  }
})
afterEach(() => {
  setCatalogueLoader(null)
  Object.assign(registry, { fr, en })
  setLanguage('fr')
})

describe('the language of a surface', () => {
  it('is loaded before the first frame, and before a snapshot in another one is drawn, with that catalogue alone', async () => {
    const page = () => document.getElementById('root')!.textContent
    await act(async () => mountRoot(createElement(Page)))
    await settle()
    // Nothing is drawn while the catalogue is on its way.
    expect(page()).toBe('')
    await act(async () => arrive())
    await settle()
    expect(page()).toBe('Undo')
    expect(asked).toEqual(['en'])
    await act(async () => push(snapshotIn('fr')))
    // The frame on screen stays as it is until the French catalogue is there.
    expect(page()).toBe('Undo')
    await act(async () => arrive())
    await settle()
    expect(page()).toBe('Annuler')
  })
})

describe('the modules of the side bar', () => {
  it('read no text when imported, before any catalogue is there', async () => {
    // Fresh modules, as in a page just loaded: a translator kept from the test above would hide an early read.
    vi.resetModules()
    const logged = vi.spyOn(console, 'error')
    await import('./Sidebar')
    expect(logged).not.toHaveBeenCalled()
    logged.mockRestore()
  })
})
