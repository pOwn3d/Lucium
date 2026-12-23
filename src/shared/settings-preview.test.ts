// What « Aperçu en direct » shows of the settings, and how it is told (settings-preview.ts).

import { beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from './i18n'
import { previewDescription, previewModel, type PreviewLook } from './settings-preview'
import { NBSP } from './french-typography'

const LOOK: PreviewLook = {
  sidebarRight: false,
  sidebarVisible: true,
  showToolbar: true,
  compactMode: false,
  interfaceAppearance: 'auto',
  uiScale: 100,
  windowBorder: 10,
  windowVibrancy: 'none',
  sidebarOpacity: 100,
  cardOutline: false,
  showReloadAllButton: false, density: 'standard', shape: 'round'
}

beforeEach(() => setLanguage('fr'))

describe('the window of the preview', () => {
  it('is the usual window with the default settings: the bar on the left, the toolbar, rows of 4 px', () => {
    expect(previewModel(LOOK)).toEqual({ side: 'left', sidebar: 'full', toolbar: true, rows: 4, scheme: 'auto', scale: 1, border: 10, opacity: 100, outline: false, reload: false, density: 'standard', shape: 'round' })
  })

  it('puts the bar on the side the setting says', () => {
    expect(previewModel({ ...LOOK, sidebarRight: true }).side).toBe('right')
  })

  it('follows the appearance of the interface', () => {
    expect(previewModel({ ...LOOK, interfaceAppearance: 'dark' }).scheme).toBe('dark')
    expect(previewModel({ ...LOOK, interfaceAppearance: 'light' }).scheme).toBe('light')
  })

  it('leaves out the bar and the toolbar the settings hide', () => {
    expect(previewModel({ ...LOOK, sidebarVisible: false }).sidebar).toBe('none')
    expect(previewModel({ ...LOOK, showToolbar: false }).toolbar).toBe(false)
  })

  it('is a thin strip with rows of 3 px when the window is compact, which is when the function is on and both bars are away', () => {
    expect(previewModel({ ...LOOK, compactMode: true, sidebarVisible: false, showToolbar: false })).toMatchObject({ side: 'left', sidebar: 'strip', toolbar: false, rows: 3, scheme: 'auto' })
    // The function on with the bars shown is not a compact window; the bars away with the function off is a window without bars.
    expect(previewModel({ ...LOOK, compactMode: true }).rows).toBe(4)
    expect(previewModel({ ...LOOK, sidebarVisible: false, showToolbar: false }).sidebar).toBe('none')
  })
})

describe('the visual settings of the Appearance and Search pages reach the window', () => {
  it('draws the two reload buttons of the header of the sidebar with their setting', () => {
    expect(previewModel({ ...LOOK, showReloadAllButton: true }).reload).toBe(true)
    expect(previewModel(LOOK).reload).toBe(false)
  })

  it('follows the size of the interface, the border and the hairline of the window', () => {
    expect(previewModel({ ...LOOK, uiScale: 150 }).scale).toBe(1.5)
    expect(previewModel({ ...LOOK, windowBorder: 0 }).border).toBe(0)
    expect(previewModel({ ...LOOK, cardOutline: true }).outline).toBe(true)
  })

  it('shows the opacity of the window only once a material is behind it', () => {
    expect(previewModel({ ...LOOK, sidebarOpacity: 90 }).opacity).toBe(100)
    expect(previewModel({ ...LOOK, windowVibrancy: 'sidebar', sidebarOpacity: 90 }).opacity).toBe(90)
  })
})

describe('what a screen reader is told of it', () => {
  it('says the side, the theme, and what is particular', () => {
    // t() writes French as it is printed: a no-break space before the colon (french-typography.ts).
    expect(previewDescription(previewModel({ ...LOOK, interfaceAppearance: 'dark' }))).toBe(`Aperçu${NBSP}: barre à gauche, thème sombre`)
    expect(previewDescription(previewModel({ ...LOOK, sidebarRight: true }))).toBe(`Aperçu${NBSP}: barre à droite, thème automatique`)
    expect(previewDescription(previewModel({ ...LOOK, interfaceAppearance: 'light', showToolbar: false }))).toBe(`Aperçu${NBSP}: barre à gauche, thème clair, sans barre d’outils`)
    expect(previewDescription(previewModel({ ...LOOK, sidebarVisible: false }))).toBe(`Aperçu${NBSP}: barre masquée, thème automatique`)
  })

  it('says « mode compact » once for a compact window, not the toolbar too', () => {
    const compact = previewModel({ ...LOOK, interfaceAppearance: 'dark', compactMode: true, sidebarVisible: false, showToolbar: false })
    expect(previewDescription(compact)).toBe(`Aperçu${NBSP}: barre à gauche, thème sombre, mode compact`)
  })

  it('speaks English too', () => {
    setLanguage('en')
    expect(previewDescription(previewModel({ ...LOOK, interfaceAppearance: 'dark', sidebarRight: true }))).toBe('Preview: sidebar on the right, dark theme')
  })
})
