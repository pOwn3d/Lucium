import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SizedIcon } from './ui/SizedIcon'
import { CategoryGlyph } from './settings-icons'

// The interface draws its icons with the family of the handoff (src/renderer/ui/icons, § 3). A hand-written <svg> is allowed only where the family has
// no equivalent or where CSS animates the drawing: this list says which file keeps how many, and why. A new <svg> anywhere else fails the test.
const root = join(import.meta.dirname)
const KEPT: Record<string, { count: number; why: string }> = {
  'ResourcePanel.tsx': { count: 1, why: 'the two chevrons of « Tout replier » / « Tout déplier » that close in or open out: the family has no such pair' },
  'AutoReloadMark.tsx': { count: 1, why: 'the ring that fills round the icon of a tab that reloads itself: a measure drawn, not a pictogram' },
  'sidebar-icons.tsx': { count: 9, why: 'folders drawn in the colours of the space, the downloads box, the badges, the filled state marks (floating video, captured), the thaw drop and the loading ring turned by CSS: no equivalent in the family' },
  'SettingsShortcuts.tsx': { count: 2, why: 'the smile of the empty state (an illustration) and the command key, which the family does not have' },
  'settings-parts.tsx': { count: 3, why: 'the coloured tiles of RowIcon take their drawing as children (a table of pictograms to migrate on their own), the minus sign and the command key have no file' },
  'media-glyphs.tsx': { count: 2, why: 'play and pause are solid by design (a test imposes it)' },
  'MediaPlayer.tsx': { count: 4, why: 'the speaker, solid and struck out, the flying note, and the « 10 » in a circling arrow of the two seek buttons' },
  'DownloadStatus.tsx': { count: 1, why: 'the segment of the download icon grows with the progress: drawn from the percentage' },
  'Toolbar.tsx': { count: 1, why: 'the capture mark is a ring with a dot, which the family does not have' },
  'SyncSettings.tsx': { count: 1, why: 'a QR code: data, not an icon' },
  'QrPanel.tsx': { count: 1, why: 'a QR code: data, not an icon' },
  'littlearc.tsx': { count: 1, why: 'the 28 x 34 sheet of a download: an illustration' },
  'BackgroundVideoControls.tsx': { count: 1, why: 'the loop sign (infinity) has no file in the family' },
  'IconPicker.tsx': { count: 1, why: 'the picture sign has no file in the family' },
  'FloatingVideoBar.tsx': { count: 1, why: 'the jump of 10 seconds is an arrow with the number of seconds written in it' },
  'PlusMenu.tsx': { count: 1, why: 'the tail of the bubble: a shape, not an icon' },
  'SitePanel.tsx': { count: 1, why: 'the tail of the bubble: a shape, not an icon' },
  'AppMenuButton.tsx': { count: 1, why: 'the three lines of the menu button: the family has no such file' },
  'ExtensionActions.tsx': { count: 1, why: 'the double chevron of the overflow: the family has no such file' },
  'SidebarRows.tsx': { count: 1, why: 'the grip of 8 px wide: the family grip is 16 wide and would move the row' },
  'CommandBar.tsx': { count: 1, why: 'the return key: the family has no such file' },
  'stroke-glyph.tsx': { count: 1, why: 'strokes of 2 to 3 px given by the shared table of the site data overlay: to migrate with it' },
  'components/favicon-icon.tsx': { count: 2, why: 'the stand-in favicons (globe, puzzle) are sized by the favicon class' },
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'icons' || name === 'node_modules' ? [] : sources(path)
    return /\.tsx$/.test(name) && !/\.test\./.test(name) ? [path] : []
  })
}

describe('the inline drawings of the interface', () => {
  const files = sources(root)
    .map((path) => ({ name: relative(root, path).split(sep).join('/'), text: readFileSync(path, 'utf8') }))
    .filter(({ name }) => name !== 'ui/Icon.tsx')

  it('are the exceptions listed above and nothing else', () => {
    const found: Record<string, number> = {}
    for (const { name, text } of files) {
      const count = (text.match(/<svg\b/g) ?? []).length
      if (count > 0) found[name] = count
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(KEPT).map(([name, { count }]) => [name, count])))
  })

  it('each give a reason', () => {
    for (const [name, { why }] of Object.entries(KEPT)) expect(why.length, name).toBeGreaterThan(10)
  })

  // A button that carries an icon of the family says its name twice: to the screen reader (aria-label) and to the pointer (title), from one text.
  it('give an icon button the same text as aria-label and as title', () => {
    const wrong: string[] = []
    for (const { name, text } of files) {
      for (const [block] of text.matchAll(/<button\b[\s\S]*?<\/button>/g)) {
        if (!/<(SizedIcon|Icon|UiIcon)\b/.test(block)) continue
        const tag = block.slice(0, block.indexOf('>', block.search(/onClick=|aria-label=|title=/) + 1) + 1)
        const label = /aria-label=\{t\('([^']+)'/.exec(block.split('\n').slice(0, 3).join('\n'))?.[1]
        const title = /title=\{t\('([^']+)'/.exec(block.split('\n').slice(0, 3).join('\n'))?.[1]
        if (tag && label && title && label !== title) wrong.push(`${name}: ${label} / ${title}`)
      }
    }
    expect(wrong).toEqual([])
  })

  // A button that holds only an icon has no text for the screen reader: without an aria-label it is announced as « button ». Removing the label of one fails this test.
  it('give a button that holds only an icon an aria-label', () => {
    const unnamed: string[] = []
    for (const { name, text } of files) {
      for (const [block] of text.matchAll(/<button\b[\s\S]*?<\/button>/g)) {
        // The opening tag ends at the first `>` outside braces (an arrow function holds one).
        let depth = 0
        let end = -1
        for (let at = 0; at < block.length && end < 0; at++) {
          if (block[at] === '{') depth++
          else if (block[at] === '}') depth--
          else if (block[at] === '>' && depth === 0 && block[at - 1] !== '=') end = at
        }
        const opening = block.slice(0, end + 1)
        const inner = block.slice(end + 1, -'</button>'.length)
        if (!/<(SizedIcon|Icon|UiIcon)\b/.test(inner)) continue
        const rest = inner.replace(/<(SizedIcon|Icon|UiIcon)\b[^>]*?\/>/g, '').trim()
        if (rest === '' && !/aria-label=/.test(opening)) unnamed.push(`${name}: ${opening.replace(/\s+/g, ' ').slice(0, 90)}`)
      }
    }
    expect(unnamed).toEqual([])
  })

  it('draw a small control with the stroke of the family at the size of the control', () => {
    const markup = renderToStaticMarkup(createElement(SizedIcon, { name: 'close', size: 10, className: 'x' }))
    expect(markup).toContain('--glyph-size:10px')
    expect(markup).toContain('stroke-width="1.5"')
    expect(markup).toContain('class="lu-sized x"')
    expect(renderToStaticMarkup(createElement(CategoryGlyph, { icon: 'person' }))).toContain('data-size="16"')
  })
})
