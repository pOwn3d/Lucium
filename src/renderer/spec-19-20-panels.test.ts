// The shared look of the panels fixed by SPEC §§ 19.2, 19.7 and 20.5: « Fermer » is a secondary button, the empty states say the absence, and a search field
// of a header says « Rechercher » alone and is at least 220 px wide.

import { readFileSync } from 'node:fs'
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

describe('the empty states (SPEC § 19.2)', () => {
  it('say « Aucun téléchargement » in the popover of the downloads, whose header already says « Téléchargements »', () => {
    expect(t('empty.downloads.title')).toBe('Aucun téléchargement')
    expect(t('empty.downloads.text')).toBe('Les fichiers téléchargés depuis le lancement de Lucium apparaissent ici.')
    const panels = source('./Panels.tsx')
    expect(panels).toContain(`<EmptyState icon="download" title={t('empty.downloads.title')}>`)
    expect(panels).not.toMatch(/<EmptyState icon="download" title=\{t\('sidebar\.telechargements'\)\}/)
  })
  it('say « Aucun fichier » in the library and « Rien à lire plus tard » in the reading list', () => {
    expect(t('file-library.aucun-fichier')).toBe('Aucun fichier')
    expect(t('read-later.rien-a-lire-plus-tard')).toBe('Rien à lire plus tard')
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
})
