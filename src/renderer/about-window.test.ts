// The About window drawn to markup with the real component: what it promises, with the four links of the About group and the notes that say nothing is sent.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ABOUT_ROWS, aboutShownDetail } from '@shared/about'
import { setLanguage } from '@shared/i18n'

vi.mock('./api', () => ({ api: () => ({ aboutVersion: () => new Promise(() => undefined), aboutEngine: () => new Promise(() => undefined), aboutUpdateState: () => new Promise(() => undefined) }) }))

import { AboutWindow } from './AboutWindow'

describe('the About window', () => {
  it('names the application, offers to copy the versions and to look for updates, and carries every link of the About group', () => {
    setLanguage('fr')
    const html = renderToStaticMarkup(createElement(AboutWindow))
    expect(html).toContain('<h1>Lucium</h1>')
    // The logo (the default version, Clair), not a glyph drawn in the page.
    expect(html).toMatch(/<img src="[^"]*app-icons\/clair\.png" alt="" width="80" height="80"/)
    expect(html).toContain('Copier les informations de version')
    expect(html).toContain('aria-label="Rechercher les mises à jour"')
    expect(html).toContain('>Vérifier</button>')
    expect(html).toContain('Rien n’est envoyé à ConsilioWEB')
    expect(html).toContain('Fourni sans aucune garantie (GPL-3.0, sections 15 et 16).')
    expect(html).toContain('© 2026 les contributeurs de Lucium — un projet de ConsilioWEB')
    for (const row of ABOUT_ROWS) expect(html).toContain(`aria-label="${row.label} (${aboutShownDetail(row.detail)})"`)
    // Nothing to copy before the main process has answered.
    expect(html).toMatch(/<button type="button" class="lu lu-btn secondary" aria-disabled="true" data-action="copy"/)
  })
})
