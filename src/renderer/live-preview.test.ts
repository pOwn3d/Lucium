// @vitest-environment happy-dom
// The card « Aperçu en direct » (LivePreview.tsx), drawn: it follows the settings, is one image for a screen reader, and only the top of a page draws it.

import { createElement, type ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { defaultTheme, spaceGround } from '@shared/theme'
import { FoldPassContext, type FoldPass } from './settings-context'
import { LivePreview } from './LivePreview'
import { mount, type Mounted } from './dom.test-support'
import { NBSP } from '@shared/french-typography'

let mounted: Mounted | null = null
beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const draw = (element: ReactElement): HTMLElement => {
  mounted = mount(element)
  return mounted.container
}
const inPass = (pass: FoldPass, patch: Partial<ReturnType<typeof defaultSettings>> = {}) => createElement(FoldPassContext.Provider, { value: pass }, createElement(LivePreview, { settings: { ...defaultSettings(), ...patch } }))
const thumb = (root: HTMLElement) => root.querySelector<HTMLElement>('.preview-thumb')!

describe('« Aperçu en direct »', () => {
  it('draws the window as the settings are now, and says it as one image', () => {
    const root = draw(inPass('page', { sidebarRight: true, interfaceAppearance: 'dark' }))
    expect(thumb(root).getAttribute('role')).toBe('img')
    expect(thumb(root).getAttribute('aria-label')).toBe(`Aperçu${NBSP}: barre à droite, thème sombre`)
    expect([thumb(root).dataset['side'], thumb(root).dataset['sidebar'], thumb(root).dataset['rows']]).toEqual(['right', 'full', '4'])
    // The scheme of the interface is the one of the thumbnail; the rows, the mark of the space and the page are drawn.
    expect(thumb(root).getAttribute('style')).toContain('color-scheme: dark')
    expect(root.querySelectorAll('.pv-tab').length).toBe(4)
    expect(root.querySelector('.pv-mark')).not.toBeNull()
    expect(root.querySelector('.pv-tab.active')).not.toBeNull()
    expect(root.querySelector('.pv-toolbar')).not.toBeNull()
  })

  it('follows the system for an automatic appearance: no scheme is forced', () => {
    expect(thumb(draw(inPass('page'))).getAttribute('style')).not.toContain('color-scheme')
  })

  it('takes the appearance of the space on screen over the one of the interface, and the interface one for an automatic space', () => {
    const state = createInitialState({ now: 1, newId: () => 'id' })
    const scheme = (appearance: 'auto' | 'light' | 'dark', interfaceAppearance: 'auto' | 'light' | 'dark') => {
      const space = { ...state.spaces[0]!, theme: { ...defaultTheme(), appearance } }
      const root = draw(createElement(FoldPassContext.Provider, { value: 'page' as const }, createElement(LivePreview, { settings: { ...defaultSettings(), interfaceAppearance }, space })))
      const drawn = thumb(root).dataset['scheme']
      mounted!.unmount()
      mounted = null
      return drawn
    }
    expect(scheme('dark', 'auto')).toBe('dark')
    expect(scheme('light', 'dark')).toBe('light')
    expect(scheme('auto', 'dark')).toBe('dark')
    expect(scheme('auto', 'auto')).toBe('auto')
  })

  it('hands the border, the opacity and the scale of the interface to the drawing', () => {
    const look = thumb(draw(inPass('page', { uiScale: 150, windowBorder: 4, windowVibrancy: 'sidebar', sidebarOpacity: 90, cardOutline: true }))).style
    expect([look.getPropertyValue('--pv-scale'), look.getPropertyValue('--pv-border'), look.getPropertyValue('--pv-opacity')]).toEqual(['1.5', '4', '90'])
    expect(thumb(mounted!.container).dataset['outline']).toBe('true')
  })

  it('draws the reload buttons of the header of the sidebar with their setting', () => {
    const buttons = (showReloadAllButton: boolean) => draw(inPass('page', { showReloadAllButton })).querySelectorAll('.pv-buttons > *').length
    expect(buttons(false)).toBe(1)
    mounted!.unmount()
    expect(buttons(true)).toBe(3)
  })

  it('takes the colour of the space on screen, in both schemes, and keeps its own without a space', () => {
    const state = createInitialState({ now: 1, newId: () => 'id' })
    const space = { ...state.spaces[0]!, theme: defaultTheme() }
    const styled = thumb(draw(createElement(FoldPassContext.Provider, { value: 'page' as const }, createElement(LivePreview, { settings: defaultSettings(), space })))).getAttribute('style')
    expect(styled).toContain(`--pv-space: light-dark(${spaceGround(space.theme, 'light')}, ${spaceGround(space.theme, 'dark')})`)
    mounted!.unmount()
    expect(thumb(draw(inPass('page'))).getAttribute('style')).not.toContain('--pv-space')
  })

  it('draws no sidebar when it is hidden, and no toolbar when the toolbar is', () => {
    const root = draw(inPass('page', { sidebarVisible: false, showToolbar: false }))
    expect(root.querySelector('.pv-sidebar')).toBeNull()
    expect(root.querySelector('.pv-toolbar')).toBeNull()
    expect(thumb(root).getAttribute('aria-label')).toBe(`Aperçu${NBSP}: barre masquée, thème automatique, sans barre d’outils`)
  })

  it('is a thin strip with rows of 3 px for a compact window', () => {
    const root = draw(inPass('page', { compactMode: true, sidebarVisible: false, showToolbar: false }))
    expect([thumb(root).dataset['sidebar'], thumb(root).dataset['rows']]).toEqual(['strip', '3'])
  })

  it('names itself with the title and the line of help of the card', () => {
    const root = draw(inPass('page'))
    expect(root.querySelector('.preview-title')?.textContent).toBe('Aperçu en direct')
    expect(root.querySelector('.preview-help')?.textContent).toBe('Votre fenêtre, avec l’espace affiché. Elle suit les réglages de la fenêtre et reste en haut quand on fait défiler.')
  })

  it('is drawn at the top of a page only: not in « Plus de réglages », a search, a subpage or a part drawn whole', () => {
    for (const pass of ['more', 'all', 'whole', 'sub:containers'] as const) {
      const root = draw(inPass(pass))
      expect(root.querySelector('.preview-card'), pass).toBeNull()
      mounted!.unmount()
      mounted = null
    }
  })
})
