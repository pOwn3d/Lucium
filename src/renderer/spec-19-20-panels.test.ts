// The shared look of the panels fixed by SPEC §§ 19.2, 19.7 and 20.5: « Fermer » is a secondary button, the empty states say the absence, and a search field
// of a header says « Rechercher » alone and is at least 220 px wide.

import { readdirSync, readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { SearchField } from './ui/controls'

const source = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
const rule = (css: string, selector: string): string => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.\\[\\]()>]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? ''

beforeEach(() => setLanguage('fr'))

describe('« Fermer » (SPEC § 19.7)', () => {
  it('is never the main button of a panel: the accent is for the main action, and closing is not one', () => {
    const files = ['Discover.tsx', 'ReadLater.tsx', 'ShortcutHelp.tsx', 'ArcGuide.tsx', 'QrPanel.tsx', 'templates/ListPanel.tsx']
    for (const file of files) {
      const text = source(`./${file}`)
      expect(text, file).not.toMatch(/variant="primary"[^\n]*\}>\s*\{(?:doneLabel \?\? )?t\('templates\.fermer'\)/)
      expect(text, file).not.toMatch(/primary=\{\{ label: t\('templates\.fermer'\)/)
      expect(text, file).not.toMatch(/variant=\{primary \? 'secondary' : 'primary'\}/)
    }
  })
})

describe('« Fermer » in every panel of the renderer (SPEC § 19.7, « partout »)', () => {
  it('is not a primary button in any file: a button whose label is a « close » key is secondary', () => {
    const files = readdirSync(new URL('./', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx$/.test(f) && !/\.test\./.test(f))
    expect(files.length).toBeGreaterThan(50)
    const closeKey = /t\('(?:[a-z-]+\.)?(?:fermer|close)'\)/
    const offenders: string[] = []
    for (const file of files) {
      for (const chunk of source(`./${file}`).split('<Button').slice(1)) {
        const button = chunk.slice(0, chunk.indexOf('</Button>') === -1 ? 400 : chunk.indexOf('</Button>'))
        if (/variant="primary"/.test(button) && closeKey.test(button)) offenders.push(`${file}: ${button.replace(/\s+/g, ' ').slice(0, 80)}`)
      }
    }
    expect(offenders).toEqual([])
  })
  it('is secondary in the sheets of the cookies, the passwords and the notifications', () => {
    expect(source('./CookieManager.tsx')).toMatch(/variant="secondary" onClick=\{\(\) => act\.closeOverlay\(\)\}>\s*\{t\('extpage\.fermer'\)/)
    expect(source('./NoticesPanel.tsx')).toMatch(/variant="secondary" autoFocus onClick=\{onClose\}>\s*\{t\('translate\.close'\)/)
    expect(source('./PasswordsPanel.tsx').match(/variant="secondary"[^\n]*passwords-panel\.fermer|variant="secondary" onClick=\{\(\) => api\(\)\.closeOverlay\(\)\}>\s*\{t\('passwords-panel\.fermer'\)/g)).toHaveLength(4)
  })
})

describe('the empty states (SPEC § 19.2)', () => {
  it('draw their tile on --surface-2 with an icon in --texte-2, never on the accent, in the shared surface and in the list template', () => {
    const rules = [rule(source('./ui/ui.css'), '.lu-empty-tile'), rule(source('./templates/primitives.css'), '.tk-empty .tk-empty-ico')]
    for (const body of rules) {
      expect(body).toMatch(/background: var\(--surface-2\)/)
      expect(body).toMatch(/color: var\(--texte-2\)/)
      expect(body).not.toContain('accent')
    }
    // No sheet draws the tile again with the accent (list-panel.css did).
    for (const sheet of ['./templates/list-panel.css', './ui/ui.css', './styles.css', './templates/primitives.css']) {
      expect(source(sheet), sheet).not.toMatch(/(?:tk-empty-ico|lu-empty-tile)[^{]*\{[^}]*accent/)
    }
  })
  it('say « Aucun téléchargement » in the popover of the downloads, whose header already says « Téléchargements »', () => {
    expect(t('empty.downloads.title')).toBe('Aucun téléchargement')
    expect(t('empty.downloads.text')).toBe('Vos fichiers téléchargés apparaissent ici, et y restent d’un lancement à l’autre.')
    const panels = source('./Panels.tsx')
    expect(panels).toContain(`<EmptyState icon="download" title={t('empty.downloads.title')}>`)
    expect(panels).not.toMatch(/<EmptyState icon="download" title=\{t\('sidebar\.telechargements'\)\}/)
  })
  it('say « Aucun fichier » in the library and « Aucune page à lire plus tard » in the reading list', () => {
    expect(t('file-library.aucun-fichier')).toBe('Aucun fichier')
    expect(t('read-later.rien-a-lire-plus-tard')).toBe('Aucune page à lire plus tard')
  })
})

describe('the search field of a header (SPEC § 20.5)', () => {
  it('says « Rechercher » alone and keeps its full name for assistive technology', () => {
    const html = renderToStaticMarkup(createElement(SearchField, { label: 'Filtrer la liste', value: '', onChange: () => undefined }))
    expect(html).toContain('placeholder="Rechercher"')
    expect(html).toContain('aria-label="Filtrer la liste"')
  })
  it('is 220 px wide at least, in a sheet and in a list panel', () => {
    expect(rule(source('./ui/ui.css'), '.lu-search')).toMatch(/min-width: 220px/)
    expect(rule(source('./templates/list-panel.css'), '.lp-head .tk-search')).toMatch(/min-width: 220px/)
  })
  it('is not narrowed again by the sheet of the file library', () => {
    const rules = [...source('./file-library.css').matchAll(/([^{}]*\.tk-search[^{}]*)\{([^}]*)\}/g)]
    const narrower = rules.flatMap(([, selector, body]) => [...body!.matchAll(/min-width:\s*([^;}]+)/g)]
      .filter(([, value]) => !(parseFloat(value!) >= 220 && value!.trim().endsWith('px')))
      .map(([declaration]) => `${selector!.trim()} { ${declaration} }`))
    expect(narrower).toEqual([])
  })
})
