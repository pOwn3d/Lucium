// The one-off screens of § 9 of the design handoff that are not rebuilt on the sheet of ui/surfaces.tsx, measured on their sources: « Découvrir Lucium » (720 px,
// the icon of the panel, « Fermer » in the foot and no « × » in the header) and the popover of the downloads (a radius of 12, no pointer, a header of 44 px, the
// empty state of § 4.13, the icons of the family). The sheets that are rebuilt on ui/surfaces.tsx (« Signaler un problème », « Nouveautés », the shortcuts) have
// their own tests (problem-report.test.ts, launch-sheets.test.ts, shortcut-sheet.test.ts).

import { describe, expect, it } from 'vitest'
import discoverCss from './discover.css?raw'
import discoverSource from './Discover.tsx?raw'
import panelsSource from './Panels.tsx?raw'
import popoversCss from './popovers.css?raw'

const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '')

describe('« Découvrir Lucium »', () => {
  it('is 820 px wide (board DC01)', () => {
    expect(withoutComments(discoverCss)).toMatch(/\.dv \{[^}]*width: min\(820px,/)
  })

  it('wears the icon of the panel in its title, and has no « × » in the header: « Fermer » stands there in words and Escape closes it', () => {
    expect(discoverSource).toMatch(/<UiIcon name="sparkle" \/>/)
    expect(discoverSource).not.toContain('fermer-echap')
    expect(discoverSource).toMatch(/<div className="dv-title">[\s\S]*<Button variant="secondary" onClick=\{leave\}>[\s\S]*templates\.fermer[\s\S]*<\/header>/)
  })
})

describe('the popover of the downloads', () => {
  const css = withoutComments(popoversCss)

  it('hangs from its button without a pointer, with the radius of a popover (12) and a header of 44 px', () => {
    expect(css).not.toContain('.dlpop::after')
    expect(css).toMatch(/\.popover-left \.dlpop \{[^}]*border-radius: var\(--r-grand\)/)
    expect(css).toMatch(/\.dlpop \.dlpop-head \{[^}]*min-height: 44px/)
  })

  it('has its buttons at 30 px, and the empty state of § 4.13 when nothing was downloaded', () => {
    expect(css).toMatch(/\.dlpop \.dlpop-button \{[^}]*width: 30px; height: 30px/)
    expect(panelsSource).toMatch(/<EmptyState icon="download"/)
  })

  it('puts the title alone at the head, and at the foot the library then « Effacer la liste », after the list', () => {
    expect(panelsSource).toMatch(/<h2>\{t\('sidebar\.telechargements'\)\}<\/h2>\s*<\/div>/)
    expect(panelsSource).toMatch(/<ul className="dlpop-list">[\s\S]*<div className="dlpop-foot">[\s\S]*file-library\.titre[\s\S]*panels\.tout-effacer/)
  })

  it('draws no icon of its own: the icons are those of the family (and play and pause the media player’s, which a test demands)', () => {
    expect(panelsSource).not.toContain('ICON_PROPS')
    expect(panelsSource).toContain("<UiIcon name={action === 'reveal' ? 'folder-open' : action === 'clear' ? 'clean' : 'close'} />")
  })
})
