import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { helpDocument } from '@shared/help-document'
import { setLanguage } from '@shared/i18n'
import { HelpView, sectionAsked } from './HelpPage'

const actions = { link: () => {}, copy: async () => true }
const draw = (source: string) => renderToStaticMarkup(createElement(HelpView, { doc: helpDocument(source), lang: 'fr', actions }))

describe('the help page', () => {
  it('draws the real French README without a Markdown symbol: titles, lists, links, tables and code blocks', () => {
    setLanguage('fr')
    const html = draw(readFileSync(join(process.cwd(), 'README.fr.md'), 'utf8'))
    // What a block of code holds is shown as written.
    const prose = html.replace(/<pre[\s\S]*?<\/pre>/g, '').replace(/<[^>]*>/g, ' ')
    expect(prose).not.toMatch(/\*\*|\]\(|```|`|(^|\s)#{2,3}\s/)
    for (const tag of ['<h2 id="utiliser-lucium"', '<ul>', '<table>', '<pre', '<a ', '<blockquote>', '<nav ']) expect(html, tag).toContain(tag)
    expect(html).toContain('>Copier</button>')
    expect(html).not.toContain('<img')
  })

  it('shows the HTML of a file as text', () => {
    const html = draw('## <script>alert(1)</script>\n\n<img src="https://example.org/x.png">')
    expect(html).not.toMatch(/<script|<img/)
    expect(html).toContain('&lt;img src=')
  })

  it('gives a link its web address and leaves one that leads nowhere as words', () => {
    const html = draw('[doc](docs/drm.md) [here](#a) [bad](javascript:alert)')
    expect(html).toContain('href="https://github.com/pOwn3d/Lucium/blob/main/docs/drm.md"')
    expect(html).toContain('href="#a"')
    expect(html).not.toContain('javascript:')
    expect(html).toContain('<span>bad</span>')
  })

  it('opens on « Utiliser Lucium » unless another section is asked', () => {
    expect([sectionAsked(''), sectionAsked('#privacy'), sectionAsked('#start'), sectionAsked('#toString')]).toEqual(['start', 'privacy', 'start', 'start'])
  })
})
