// The About window drawn to markup with the real component: what it promises, with the four links of the About group and the notes that say nothing is sent.

import { readFileSync } from 'node:fs'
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

// Settings › À propos, a narrow window: the label of a link comes first. The address took the whole row (`flex: none`) and left the label a box of 0 px,
// one word per line, with the arrow pushed out of the card. Vitest lays nothing out, so this reads the rules.
describe('the link rows of the About group', () => {
  const css = readFileSync(new URL('./about.css', import.meta.url), 'utf8')
  const rule = (selector: string): string => new RegExp(`^${selector.replaceAll('.', '\\.')} \\{([^}]*)\\}`, 'm').exec(css)?.[1] ?? ''

  it('the address takes only the room the label leaves, and is cut with an ellipsis', () => {
    const detail = rule('.about-detail')
    for (const declaration of ['flex: 1 1 0;', 'min-width: 0;', 'overflow: hidden;', 'text-overflow: ellipsis;', 'white-space: nowrap;']) expect(detail, declaration).toContain(declaration)
    expect(rule('.about-link .pref-label')).toContain('flex: 0 1 auto;')
  })

  // The About window (1.1.30): `flex: 1` reached the two icon boxes too, so icon, label and arrow shared the row in three columns.
  it('gives the free room of a row of the About window to the label, not to its icons', () => {
    const grown = [...css.matchAll(/^(\.about-link-row[^{]*span[^{]*)\{[^}]*flex: 1;/gm)].map((match) => match[1]!.trim())
    expect(grown).toEqual(['.about-link-row > span:not(.lu-sized)'])
  })
})
