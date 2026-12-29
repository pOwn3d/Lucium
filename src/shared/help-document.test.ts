import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPOSITORY_URL } from './about'
import { HELP_SECTIONS, helpCode, helpDocument, helpLinkTarget, helpText, type HelpBlock, type HelpSpan } from './help-document'

const readme = (file: string) => helpDocument(readFileSync(join(process.cwd(), file), 'utf8'))

const spansOf = (block: HelpBlock): HelpSpan[] => {
  if (block.kind === 'code') return []
  if (block.kind === 'list') return block.items.flat()
  if (block.kind === 'table') return [...block.header.flat(), ...block.rows.flat(2)]
  return block.spans
}
const flat = (list: HelpSpan[]): HelpSpan[] => list.flatMap((span) => ('spans' in span ? [span, ...flat(span.spans)] : [span]))

describe.each(['README.fr.md', 'README.md'])('the help page read from %s', (file) => {
  const doc = readme(file)
  const all = doc.blocks.flatMap((block) => flat(spansOf(block)))

  it('shows no Markdown symbol: titles, lists, links and code blocks are all read', () => {
    const texts = all.flatMap((span) => (span.kind === 'text' ? [span.text] : []))
    expect(texts.filter((text) => /\*\*|`|\]\(|!\[|^#{1,3} |^> |<a |^-{3,}$/.test(text))).toEqual([])
    expect(new Set(doc.blocks.map((block) => block.kind))).toEqual(new Set(['heading', 'paragraph', 'quote', 'list', 'table', 'code']))
    expect(all.some((span) => span.kind === 'link')).toBe(true)
  })

  it('lists its sections, without the README’s own list of them', () => {
    expect(doc.sections).toHaveLength(10)
    expect(doc.sections.map((section) => section.id)).not.toContain('sommaire')
    expect(doc.sections.map((section) => section.id)).not.toContain('contents')
  })

  it('has the sections the page is opened on', () => {
    const ids = doc.sections.map((section) => section.id)
    for (const wanted of Object.values(HELP_SECTIONS)) expect(ids.filter((id) => (wanted as readonly string[]).includes(id))).toHaveLength(1)
  })

  it('has every anchor its own links name, and a web address for every other link', () => {
    const anchors = new Set(doc.blocks.flatMap((block) => (block.kind === 'heading' ? [block.id, block.alias ?? block.id] : [])))
    for (const span of all) {
      if (span.kind !== 'link') continue
      if (span.href.startsWith('#')) expect(anchors, span.href).toContain(decodeURIComponent(span.href.slice(1)))
      else expect(helpLinkTarget(span.href), span.href).toMatch(/^https:\/\//)
    }
  })
})

describe('helpDocument', () => {
  it('keeps HTML as text: nothing of the file is interpreted', () => {
    const doc = helpDocument('<script>alert(1)</script>\n\n**<img src=x onerror=alert(1)>**\n\n```\n<b>\n```')
    expect(doc.blocks).toEqual([
      { kind: 'paragraph', spans: [{ kind: 'text', text: '<script>alert(1)</script>' }] },
      { kind: 'paragraph', spans: [{ kind: 'strong', spans: [{ kind: 'text', text: '<img src=x onerror=alert(1)>' }] }] },
      { kind: 'code', text: '<b>' }
    ])
  })

  it('reads marks inside marks, and leaves images out', () => {
    const doc = helpDocument('![a](x.png)\n**see [`a`](docs/a.md)**')
    expect(doc.blocks).toEqual([{ kind: 'paragraph', spans: [{ kind: 'strong', spans: [{ kind: 'text', text: 'see ' }, { kind: 'link', href: 'docs/a.md', spans: [{ kind: 'code', text: 'a' }] }] }] }])
    expect(helpText(spansOf(doc.blocks[0]!))).toBe('see a')
  })

  it('takes a code block as it is written, quotes and images included', () => {
    expect(helpDocument('```\n> a\n![b](c)\n---\n```').blocks).toEqual([{ kind: 'code', text: '> a\n![b](c)\n---' }])
  })

  it('gives the text of a block of code by its place, and nothing else', () => {
    const doc = helpDocument('```\none\n```\ntext\n```\ntwo\n```')
    expect([helpCode(doc, 0), helpCode(doc, 1), helpCode(doc, 2), helpCode(doc, -1)]).toEqual(['one', 'two', null, null])
  })
})

describe('helpLinkTarget', () => {
  it('opens web addresses and files of the repository only', () => {
    expect(helpLinkTarget('https://lucium.app/telecharger/')).toBe('https://lucium.app/telecharger/')
    expect(helpLinkTarget('docs/drm.md')).toBe(`${REPOSITORY_URL}/blob/main/docs/drm.md`)
    for (const refused of ['#faq', '', 'javascript:alert(1)', 'file:///etc/passwd', 'lucium-ui://extensions/', 'data:text/html,x', 'mailto:a@b.c', '//evil.example', '/etc/passwd', '../../../../../evil', 'a\\b', 7, null]) {
      expect(helpLinkTarget(refused), String(refused)).toBeNull()
    }
  })
})
