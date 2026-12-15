// @vitest-environment happy-dom
// The card « Aperçu en direct » (LivePreview.tsx), drawn: it follows the settings, is one image for a screen reader, and only the top of a page draws it.

import { createElement, type ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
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
    // The scheme of the interface is the one of the thumbnail; the rows, the favourites and the page are drawn.
    expect(thumb(root).getAttribute('style')).toContain('color-scheme: dark')
    expect(root.querySelectorAll('.pv-tab').length).toBe(5)
    expect(root.querySelectorAll('.pv-favorite').length).toBe(4)
    expect(root.querySelector('.pv-tab.active')).not.toBeNull()
    expect(root.querySelector('.pv-toolbar')).not.toBeNull()
  })

  it('follows the system for an automatic appearance: no scheme is forced', () => {
    expect(thumb(draw(inPass('page'))).getAttribute('style')).not.toContain('color-scheme')
  })

  it('hands the size of the command bar, the border, the opacity and the scale of the interface to the drawing', () => {
    const style = (patch: Partial<ReturnType<typeof defaultSettings>>) => thumb(draw(inPass('page', patch))).style
    expect([style({}).getPropertyValue('--pv-bar-width'), style({}).getPropertyValue('--pv-bar-height')]).toEqual(['50%', '55%'])
    mounted!.unmount()
    expect(style({ commandBarWidthPercent: 80 }).getPropertyValue('--pv-bar-width')).toBe('80%')
    mounted!.unmount()
    const look = style({ uiScale: 150, windowBorder: 4, windowVibrancy: 'sidebar', sidebarOpacity: 70, cardOutline: true })
    expect([look.getPropertyValue('--pv-scale'), look.getPropertyValue('--pv-border'), look.getPropertyValue('--pv-opacity')]).toEqual(['1.5', '4', '70'])
    expect(thumb(mounted!.container).dataset['outline']).toBe('true')
    expect(mounted!.container.querySelector('.pv-bar .pv-bar-field')).not.toBeNull()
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
    expect(root.querySelector('.preview-help')?.textContent).toBe('La fenêtre change avec chaque réglage de cette page.')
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
