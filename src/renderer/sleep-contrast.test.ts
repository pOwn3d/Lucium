// The title of a tab that sleeps (spec § 5.2): it keeps the colour of any title. What says that the tab sleeps is the icon at 55 % with its moon, and the bubble
// « En veille : se recharge à l’ouverture », not a faded title. It takes the main ink of the sidebar, whose contrast on the colours of a space
// is measured in shared/theme-roles.test.ts and seen-surfaces-contrast.test.ts.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import sidebarCss from './sidebar.css?raw'

/** The rules of the sheet, comments taken out, as `selector { declarations }`. */
const rulesOf = (css: string): Array<{ selector: string; body: string }> => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector!.trim(), body: body!.trim() }))

/** The declarations of every rule whose selector names a sleeping tab or pane and this part of its row. */
const declarationsFor = (part: string): string[] => rulesOf(sidebarCss).filter(({ selector }) => /\.(tab|split-pill)\.asleep/.test(selector) && selector.includes(part)).map(({ body }) => body)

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
    expect(moon).toMatch(/color:\s*var\(--texte-2\)/)
  })

  it('says what it means on its icon, in the three languages of the interface, and in the description of its button for a screen reader', () => {
    const rows = readFileSync(new URL('./SidebarRows.tsx', import.meta.url), 'utf8')
    expect(rows).toContain(`title={asleep && !quiet ? t('sidebar.en-veille-info-bulle') : undefined}`)
    expect(rows).toContain(`aria-description={moon && !states.includes('asleep') ? t('sidebar.en-veille-info-bulle') : undefined}`)
    // A sleeping row of the list and a sleeping pane of a split view draw it; the tab on screen does not.
    expect(rows).toContain('asleep={moon}')
    expect(rows).toContain(`asleep={runtime.tabs[tab.id]?.awake === false && tab.id !== activeId}`)
    expect(rows).toContain('const moon = dimmed && !active')
  })

  // The ink of the title is the main ink of the sidebar, measured on the colour of the space at rest and under the wash of the pointer.
  it('takes the ink of the row (`--sb-text`), at rest and under the pointer alike, as an awake tab and a pane of a split view do', () => {
    expect(rulesOf(sidebarCss).filter(({ selector }) => selector.includes(':hover .tab-title'))).toEqual([])
    expect(sidebarCss).toMatch(/\.sidebar \.tab \{[^}]*color: var\(--sb-text\)/)
    expect(sidebarCss).toMatch(/\.sidebar \.split-pill \{[^}]*color: var\(--sb-text\)/)
    expect(sidebarCss).toMatch(/--sb-text:\s*var\(--space-texte, var\(--texte\)\)/)
    expect(sidebarCss).toContain('.sidebar .tab:hover { background: var(--survol); }')
    expect(sidebarCss).toContain('.sidebar .split-pill:hover { background: var(--survol); }')
    // A text a person chose for a picture behind the tabs stays theirs.
    expect(readFileSync(new URL('./Sidebar.tsx', import.meta.url), 'utf8')).toContain(`'--sb-text': ink[0]`)
  })

  it('keeps its icon faded: only the icon, not the title', () => {
    expect(declarationsFor('.tab-icon').join(' ')).toMatch(/opacity:\s*0\.55/)
  })
})
