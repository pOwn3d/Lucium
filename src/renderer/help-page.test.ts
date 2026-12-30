import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { helpDocument } from '@shared/help-document'
import { setLanguage } from '@shared/i18n'
import { HelpView, sectionAsked, Spans } from './HelpPage'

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

  it('follows a link on the left and middle buttons only: a right click opens nothing', () => {
    const followed: string[] = []
    const heard = { link: (href: string) => followed.push(href), jump: (id: string) => followed.push(`#${id}`), copy: async () => true }
    const block = helpDocument('[doc](docs/drm.md) [here](#a)').blocks[0]
    if (block?.kind !== 'paragraph') throw new Error('a paragraph was expected')
    // The elements themselves are read: there is no DOM here to click in.
    const drawn = Spans({ list: block.spans, actions: heard }) as ReactElement[]
    const links = drawn.filter((item): item is ReactElement<{ onClick(e: unknown): void; onAuxClick(e: unknown): void }> => typeof item === 'object' && item.type === 'a')
    expect(links).toHaveLength(2)
    const press = (button: number) => ({ button, preventDefault: () => {} })
    for (const { props } of links) for (const button of [2, 3, 4]) props.onAuxClick(press(button))
    expect(followed).toEqual([])
    for (const { props } of links) props.onAuxClick(press(1))
    for (const { props } of links) props.onClick(press(0))
    expect(followed).toEqual(['docs/drm.md', '#a', 'docs/drm.md', '#a'])
  })

  it('opens on « Utiliser Lucium » unless another section is asked', () => {
    expect([sectionAsked(''), sectionAsked('#privacy'), sectionAsked('#start'), sectionAsked('#toString')]).toEqual(['start', 'privacy', 'start', 'start'])
  })
})
