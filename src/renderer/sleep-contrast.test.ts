// The title of a tab that sleeps (spec § 5.2): it keeps the colour of any title. What says that the tab sleeps is the icon at 55 % with its moon, and the bubble
// « En veille : se recharge à l’ouverture », not a faded title. Before, the title took the secondary text of the space (4.5:1 measured, in place of 55 % of the
// text, 3.1:1 in light); now it takes the text of the space, which the tests below measure at rest and under the pointer, on the colours of a space, at every hue.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import sidebarCss from './sidebar.css?raw'
import tokensCss from './tokens.css?raw'
import { AA_TEXT, compositeOver, contrastRatio, parseColor, type Rgba } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'
import { presetTheme } from '@shared/space-creation'
import { spaceGround, themeVars } from '@shared/theme'
import { NAMED_COLORS } from '@shared/theme-colors'

/** The rules of the sheet, comments taken out, as `selector { declarations }`. */
const rulesOf = (css: string): Array<{ selector: string; body: string }> => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector!.trim(), body: body!.trim() }))

/** The declarations of every rule whose selector names a sleeping tab or pane and this part of its row. */
const declarationsFor = (part: string): string[] => rulesOf(sidebarCss).filter(({ selector }) => /\.(tab|split-pill)\.asleep/.test(selector) && selector.includes(part)).map(({ body }) => body)

/** The ratio of an ink on a colour of a space once the wash of a hovered row is laid over it. */
const underThePointer = (ink: string | Rgba, ground: string | Rgba, scheme: Scheme): number => {
  const values = tokenValues(tokensCss, { scheme, hue: 250 })
  return contrastRatio(ink, compositeOver(colorOf(values, 'var(--tile-hover)', scheme), typeof ground === 'string' ? parseColor(ground)! : ground))
}

describe('the title of a tab that sleeps', () => {
  it('is drawn like any title: no rule of a sleeping tab or pane sets its colour apart or fades it, with a text colour chosen for a picture or without', () => {
    expect(declarationsFor('.tab-title')).toEqual([])
    expect(sidebarCss.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/asleep[^{]*\.tab-title/)
    // The only opacity a sleeping tab or pane carries is the one on the picture of its icon: none on the row, which would fade the title with the rest.
    // The moon at the end of a folder row whose tabs are never woken (`.folder-asleep`) is a glyph of its own, beside the name and not around it: it fades
    // no title, so it is the one rule set aside, by its exact selector; any other sleeping rule with an opacity still has to be the icon's.
    const folderMoon = '.sidebar .folder-asleep'
    expect(rulesOf(sidebarCss).some(({ selector }) => selector === folderMoon)).toBe(true)
    const faded = rulesOf(sidebarCss).filter(({ selector, body }) => /asleep/.test(selector) && selector !== folderMoon && /(?<![-\w])opacity:/.test(body)).map(({ selector }) => selector)
    expect(faded.length).toBeGreaterThan(0)
    for (const selector of faded) expect(selector, selector).toMatch(/ \.tab-icon > :not\(\.tab-moon\)$/)
  })

  it('has its icon at 55 %, and the moon spared by that fade: the moon is the mark, it keeps its full strength', () => {
    const icon = rulesOf(sidebarCss).filter(({ selector }) => /^\.sidebar \.(tab|split-pill)\.asleep[^,]* \.tab-icon > :not\(\.tab-moon\)$/.test(selector) && !selector.includes('custom-text'))
    expect(icon.map(({ selector }) => selector)).toEqual(['.sidebar .tab.asleep:not(.active):not(.selected) .tab-icon > :not(.tab-moon)', '.sidebar .split-pill.asleep .tab-icon > :not(.tab-moon)'])
    for (const { body } of icon) expect(body).toMatch(/opacity:\s*0\.55/)
    expect(declarationsFor('.tab-icon').join(' ')).toMatch(/opacity:\s*0\.55/)
    expect(rulesOf(sidebarCss).find(({ selector }) => selector === '.sidebar .tab-moon')?.body).not.toMatch(/opacity/)
  })

  it('wears a moon of 12 px, round, at the bottom right of the icon, in the colours of the tokens', () => {
    const moon = rulesOf(sidebarCss).find(({ selector }) => selector === '.sidebar .tab-moon')?.body ?? ''
    expect(moon).toMatch(/width:\s*12px;\s*height:\s*12px/)
    expect(moon).toMatch(/border-radius:\s*50%/)
    expect(moon).toMatch(/right:\s*-5px;\s*bottom:\s*-5px/)
    expect(moon).toMatch(/background:\s*var\(--surface\)/)
    expect(moon).toMatch(/color:\s*var\(--text-2\)/)
  })

  it('says what it means on its icon, in the three languages of the interface, and in the description of its button for a screen reader', () => {
    const rows = readFileSync(new URL('./SidebarRows.tsx', import.meta.url), 'utf8')
    expect(rows).toContain(`title={asleep ? t('sidebar.en-veille-info-bulle') : undefined}`)
    expect(rows).toContain(`aria-description={moon && !states.includes('asleep') ? t('sidebar.en-veille-info-bulle') : undefined}`)
    // A sleeping row of the list and a sleeping pane of a split view draw it; the tab on screen does not.
    expect(rows).toContain('asleep={moon}')
    expect(rows).toContain(`asleep={runtime.tabs[tab.id]?.awake === false && tab.id !== activeId}`)
    expect(rows).toContain('const moon = dimmed && !active')
  })

  // The ink of the title is the text of the space: measured on the two ends of the background of every space, as the title of any other tab is.
  it('reaches 4.5:1 at rest on the colours of a space, in both appearances and at every hue', () => {
    const low: string[] = []
    for (const scheme of ['light', 'dark'] as Scheme[]) {
      for (let hue = 0; hue < 360; hue += 5) {
        const values = tokenValues(tokensCss, { scheme, hue })
        for (const ground of ['var(--space-a)', 'var(--space-b)']) {
          const ratio = contrastRatio(colorOf(values, 'var(--text-on-space)', scheme), colorOf(values, ground, scheme))
          if (ratio < AA_TEXT) low.push(`${scheme} ${hue}: ${ground} ${ratio.toFixed(2)}`)
        }
      }
    }
    expect(low).toEqual([])
  })

  it('reaches 4.5:1 at rest on the flat colour of every colour a space can be given by name, in both appearances', () => {
    const measured: string[] = []
    const low: string[] = []
    for (const appearance of ['light', 'dark'] as const) {
      for (const color of NAMED_COLORS) {
        const theme = presetTheme(color.hex)
        // What `--sb-text` is on the shell of a window that wears this theme.
        const ink = themeVars(theme, appearance)['--text-on-space']!
        for (const ground of [spaceGround(theme, appearance)]) {
          const ratio = contrastRatio(ink, ground)
          measured.push(`${appearance} ${color.id}`)
          if (ratio < AA_TEXT) low.push(`${color.id}, ${appearance}: ${ink} on ${ground} is ${ratio.toFixed(2)}:1`)
        }
      }
    }
    // One flat colour per space and appearance (§ 18.3).
    expect(measured.length).toBe(NAMED_COLORS.length * 2)
    expect(low).toEqual([])
  })

  it('takes, at rest, the ink of the row (`--sb-text`) and, under the pointer, the ink measured on the wash: the same two rules as an awake tab, a pane of a split view included', () => {
    const hover = rulesOf(sidebarCss).filter(({ selector, body }) => selector.includes(':hover .tab-title') && body.includes('--sb-text-hover'))
    // No rule says `:not(.asleep)` any more: a sleeping row takes them too.
    expect(hover.map(({ selector }) => selector)).toEqual(['.sidebar .tab:not(.active):not(.selected):not(.private-tab):hover .tab-title', '.sidebar .split-pill:not(.active):hover .tab-title'])
    expect(sidebarCss).toMatch(/\.sidebar \.tab \{[^}]*color: var\(--sb-text\)/)
    expect(sidebarCss).toMatch(/\.sidebar \.split-pill \{[^}]*color: var\(--sb-text\)/)
    expect(sidebarCss).toMatch(/--sb-text:\s*var\(--text-on-space\)/)
  })

  it('keeps its icon faded: only the icon, not the title', () => {
    expect(declarationsFor('.tab-icon').join(' ')).toMatch(/opacity:\s*0\.55/)
  })
})

// The title of a tab, asleep or not, is written in the text of the space. Under the pointer the row takes a wash: the text is held at 4.5:1 there too,
// the ground unchanged (« Sable » in the dark appearance gave 4.46:1 with the text of the rest of the sidebar).
describe('the title of a tab under the pointer', () => {
  it('takes the ink measured on the wash of a hovered row, a tab of the list and a pane of a split view, asleep or not, and the ground stays the wash', () => {
    const rules = rulesOf(sidebarCss)
      .filter(({ selector, body }) => selector.includes(':hover .tab-title') && body.includes('--sb-text-hover'))
      .map(({ selector, body }) => `${selector} { ${body} }`)
    expect(rules).toEqual([
      '.sidebar .tab:not(.active):not(.selected):not(.private-tab):hover .tab-title { color: var(--sb-text-hover); }',
      '.sidebar .split-pill:not(.active):hover .tab-title { color: var(--sb-text-hover); }'
    ])
    expect(sidebarCss).toMatch(/--sb-text-hover:\s*var\(--text-on-tile-hover\)/)
    expect(sidebarCss).toContain('.sidebar .tab:hover { background: var(--tile-hover); }')
    expect(sidebarCss).toContain('.sidebar .split-pill:hover { background: var(--tile-hover); }')
    // A text a person chose for a picture behind the tabs stays theirs under the pointer.
    expect(readFileSync(new URL('./Sidebar.tsx', import.meta.url), 'utf8')).toContain(`'--sb-text-hover': ink[0]`)
  })

  it('reaches 4.5:1 on the colours of a space, in both appearances and at every hue', () => {
    const low: string[] = []
    for (const scheme of ['light', 'dark'] as Scheme[]) {
      for (let hue = 0; hue < 360; hue += 5) {
        const values = tokenValues(tokensCss, { scheme, hue })
        for (const ground of ['var(--space-a)', 'var(--space-b)']) {
          const ratio = underThePointer(colorOf(values, 'var(--text-on-tile-hover)', scheme), colorOf(values, ground, scheme), scheme)
          if (ratio < AA_TEXT) low.push(`${scheme} ${hue}: ${ground} ${ratio.toFixed(2)}`)
        }
      }
    }
    expect(low).toEqual([])
  })

  it('reaches 4.5:1 on the flat colour of every colour a space can be given by name, in both appearances, « Sable » in dark included', () => {
    const measured: string[] = []
    const low: string[] = []
    const before: string[] = []
    for (const appearance of ['light', 'dark'] as const) {
      for (const color of NAMED_COLORS) {
        const vars = themeVars(presetTheme(color.hex), appearance)
        for (const ground of [spaceGround(presetTheme(color.hex), appearance)]) {
          const ratio = underThePointer(vars['--text-on-tile-hover']!, ground, appearance)
          measured.push(`${appearance} ${color.id}`)
          if (ratio < AA_TEXT) low.push(`${color.id}, ${appearance}: ${vars['--text-on-tile-hover']} on ${ground} under the pointer is ${ratio.toFixed(2)}:1`)
          if (underThePointer(vars['--text-on-space']!, ground, appearance) < AA_TEXT) before.push(`${color.id}, ${appearance}`)
        }
      }
    }
    // One flat colour per space and appearance (§ 18.3).
    expect(measured.length).toBe(NAMED_COLORS.length * 2)
    expect(low).toEqual([])
    // On the flat colour the text of the rest of the sidebar reads under the pointer too: the hovered row has nothing to change.
    expect(before).toEqual([])
  })

  it('changes the text only where it has to: a colour where the text of the space reads keeps it, « Sable » in dark included', () => {
    for (const appearance of ['light', 'dark'] as const) {
      for (const color of NAMED_COLORS) {
        const theme = presetTheme(color.hex)
        const vars = themeVars(theme, appearance)
        const reads = [spaceGround(theme, appearance)].every((ground) => underThePointer(vars['--text-on-space']!, ground, appearance) >= AA_TEXT + 0.05)
        if (reads) expect(vars['--text-on-tile-hover'], `${color.id}, ${appearance}`).toBe(vars['--text-on-space'])
      }
    }
    const sand = themeVars(presetTheme(NAMED_COLORS.find((color) => color.id === 'sand')!.hex), 'dark')
    expect(sand).toMatchObject({ '--text-on-space': '#f1f2f6', '--text-on-tile-hover': '#f1f2f6' })
  })
})
