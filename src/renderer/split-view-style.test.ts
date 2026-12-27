// The split view, the mini window and Glance follow the refonte spec (§ 18.5 and § 18.6), read from the sheets and the sources themselves
// (style contracts, as in stylesheets.test.ts): the divider is a 1 px line with a 4 x 24 handle shown under the pointer, a pane has a quiet contour
// (no accent), the layout bar tells its chosen share without the accent, the mini window's main button is the accent, Glance has a 36 px bar and a 12 px radius.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PANE_BAR_HEIGHT, PEEK_HEADER_HEIGHT } from '@shared/ipc'
import { PEEK_PAGE_RADIUS, PEEK_RADIUS } from '@shared/peek'
import little from './little.css?raw'
import peek from './find-peek.css?raw'
import splitBar from './split-bar.css?raw'
import styles from './styles.css?raw'
import toolbar from './toolbar.css?raw'

const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8')

/** The declarations of every rule whose selector list contains exactly this selector, joined (comments out). */
function rule(css: string, selector: string): string {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const found = [...code.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors!.split(',').some((one) => one.trim() === selector))
  if (found.length === 0) throw new Error(`no rule for ${selector}`)
  return found.map(([, , body]) => body).join(' ')
}

describe('the row of the bars of the panes (spec 18.5)', () => {
  it('is as high as a bar in a split view: the card starts under it, and so do the outline and the buttons of the system', () => {
    const controls = readFileSync(new URL('./window-controls.css', import.meta.url), 'utf8')
    expect(rule(toolbar, '.stage.with-toolbar.split-view')).toContain(`margin-top: calc(var(--window-border, 10px) + ${PANE_BAR_HEIGHT}px)`)
    expect(rule(styles, '.shell.outlined .stage.with-toolbar.split-view::before')).toContain(`top: -${PANE_BAR_HEIGHT}px`)
    expect(rule(controls, ":root[data-controls='overlay'] .shell:has(.stage.split-view)")).toContain(`--controls-h: calc(var(--window-border, 10px) + ${PANE_BAR_HEIGHT}px)`)
    expect(app).toContain("${activeSplit ? ' split-view' : ''}")
  })
})

describe('the divider between two panes (spec 18.5)', () => {
  it('is a line of 1 px of --line', () => {
    const line = rule(styles, '.divider::before')
    expect(line).toMatch(/width: 1px/)
    expect(line).toMatch(/background: var\(--line\)/)
    expect(rule(styles, '.divider.vertical::before')).toMatch(/height: 1px/)
  })

  it('has a 4 x 24 handle of --line-strong, radius 2, that shows under the pointer and with the keyboard only', () => {
    const handle = rule(styles, '.divider::after')
    expect(handle).toMatch(/width: 4px; height: 24px/)
    expect(handle).toMatch(/border-radius: 2px/)
    expect(handle).toMatch(/background: var\(--line-strong\)/)
    expect(handle).toMatch(/opacity: 0/)
    expect(rule(styles, '.divider:hover::after')).toMatch(/opacity: 1/)
    expect(rule(styles, '.divider:focus-visible::after')).toMatch(/opacity: 1/)
    expect(rule(styles, '.divider.vertical::after')).toMatch(/width: 24px; height: 4px/)
  })

  it('does not take the accent, which is for the main action and the focus', () => {
    for (const selector of ['.divider::before', '.divider::after', '.divider:hover::after']) expect(rule(styles, selector), selector).not.toMatch(/--accent/)
  })

  it('stops its fade for « Réduire les animations »', () => {
    expect(styles).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.divider::after \{ transition: none; \} \}/)
  })
})

describe('the contour of a pane (spec 18.5)', () => {
  it('is 1 px of --line for each pane and 1.5 px of --line-strong for the active one, with no accent', () => {
    expect(rule(toolbar, '.pane-edge')).toMatch(/border: 1px solid var\(--line\)/)
    expect(rule(toolbar, '.pane-ring')).toMatch(/border: 1\.5px solid var\(--line-strong\)/)
    for (const selector of ['.pane-edge', '.pane-ring']) expect(rule(toolbar, selector), selector).not.toMatch(/--accent|--focus/)
  })

  it('is drawn for every pane, the ring only for the active one', () => {
    expect(app).toMatch(/className="pane-edge"/)
    expect(app).toMatch(/className="pane-ring" style=\{\{[^}]*visibility: split\.tabIds\[i\] === activeId \? 'visible' : 'hidden'/)
  })
})

describe('the layout bar of a split view', () => {
  it('tells the chosen share without the accent, by a wash, a ring and the ink of the text', () => {
    const pressed = rule(splitBar, ".sb-btn[aria-pressed='true']")
    expect(pressed).not.toMatch(/--accent/)
    expect(pressed).toMatch(/box-shadow: inset 0 0 0 1px/)
  })

  it('shows the focus with the token of the focus, 2 px or the 3 px of « Augmenter le contraste »', () => {
    expect(rule(splitBar, '.sb-btn:focus-visible')).toMatch(/outline: var\(--focus-width\) solid var\(--focus\)/)
  })
})

describe('the mini window (spec 18.6)', () => {
  it('has 24 px buttons in its field', () => {
    expect(rule(little, '.la-sq')).toMatch(/width: 24px; height: 24px/)
  })

  it('has a 32 px header whose buttons are 24 px: the pill, its chevron and the pin', () => {
    const header = readFileSync(new URL('./littlearc.tsx', import.meta.url), 'utf8')
    expect(header).toContain('<header className="la-header" style={{ height: LITTLE_HEADER_HEIGHT }}>')
    expect(rule(little, '.la-open')).toMatch(/height: 24px/)
    expect(rule(little, '.la-open button')).toMatch(/height: 24px/)
    expect(rule(little, '.la-pin')).toMatch(/width: 24px; height: 24px/)
    // The field holds the 24 px buttons inside the 32 px header.
    expect(rule(little, '.la-field')).toMatch(/height: 28px/)
  })

  it('names its main button « Ouvrir dans la fenêtre », the space it opens in being said by its tooltip', () => {
    const header = readFileSync(new URL('./littlearc.tsx', import.meta.url), 'utf8')
    expect(header).toContain("<span className=\"la-open-label\">{t('littlearc.ouvrir-dans-la-fenetre')}</span>")
    expect(header).toContain("t('littlearc.ouvrir-dans-name-o', { name: space.name })")
  })

  it('makes « Ouvrir dans » its main button: the accent and the ink laid on it', () => {
    const open = rule(little, '.la-open')
    expect(open).toMatch(/background: var\(--accent\)/)
    expect(open).toMatch(/color: var\(--on-accent\)/)
  })

  it('reads the scheme of the space, so that the accent is the one of that appearance', () => {
    // Set by the component, not forced by the sheet (stylesheets.test.ts, decision R6b).
    const header = readFileSync(new URL('./littlearc.tsx', import.meta.url), 'utf8')
    expect(header).toContain("colorScheme: appearance === 'light' ? 'light' : 'dark'")
    expect(rule(little, '.la')).not.toMatch(/color-scheme/)
  })
})

describe('Glance (spec 18.6)', () => {
  it('has a 36 px bar and a card of radius 12, its page rounded one edge less', () => {
    expect(PEEK_HEADER_HEIGHT).toBe(36)
    expect(PEEK_RADIUS).toBe(12)
    expect(PEEK_PAGE_RADIUS).toBe(10)
    expect(rule(peek, '.pk-card')).toMatch(/border-radius: 12px/)
    expect(rule(peek, '.pk-head')).toMatch(/border-radius: 10px 10px 0 0/)
  })

  it('makes « Ouvrir en onglet » its main button, beside « Fermer »', () => {
    const panels = readFileSync(new URL('./Panels.tsx', import.meta.url), 'utf8')
    expect(panels).toMatch(/<button className="pk-btn primary" aria-keyshortcuts=\{[^}]*\} onClick=\{\(\) => act\.peekAction\('open-in-tab'\)\}>\s*\{t\('peek\.ouvrir-en-onglet'\)\}/)
    expect(panels).toMatch(/<button className="pk-btn quiet close" [^>]*aria-label=\{t\('panels\.fermer-l-apercu-echap'\)\}/)
  })
})
