// The header of the panel docked beside the page (design handoff § 14): 36 px, on --surface so that it follows the theme, the mark of the extension, its name and
// a close button of the new interface. It used to be a dark strip written in two colours, whatever the theme.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { t } from '@shared/i18n'
import { SIDE_PANEL_HEADER_HEIGHT } from '@shared/ipc'
import stylesCss from './styles.css?raw'
import { SidePanelFrame, sidePanelInitial } from './SidePanelFrame'

const noop = (): void => undefined
const markup = (name = 'Notes'): string => renderToStaticMarkup(createElement(SidePanelFrame, { name, width: 400, margin: 8, panelAtLeft: false, onClose: noop, onWidth: noop }))

/** The body of the first rule whose selector is exactly `selector`. */
const rule = (selector: string): string => new RegExp(`(?:^|\\})\\s*${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'm').exec(stylesCss)?.[1] ?? ''

describe('the header of the docked panel', () => {
  it('is 36 px high, as the layout of the window reserves it', () => {
    expect(SIDE_PANEL_HEADER_HEIGHT).toBe(36)
    expect(markup()).toContain('height:36px')
  })

  it('carries the root class of the new interface and names its close button as its tooltip', () => {
    const html = markup()
    expect(html).toContain('class="lu side-panel-header"')
    expect(html).toContain(`aria-label="${t('app.fermer-le-panneau')}"`)
    expect(html).not.toContain('✕')
  })

  it('stands for the extension icon with the first letter of its name, a point for a name with no letter', () => {
    expect(sidePanelInitial('notes')).toBe('N')
    expect(sidePanelInitial('  été ')).toBe('É')
    expect(sidePanelInitial('')).toBe('·')
    expect(markup('notes')).toContain('<span class="side-panel-mark" aria-hidden="true">N</span>')
  })

  it('follows the theme: --surface and --texte, no colour of its own', () => {
    const header = rule('.side-panel-header')
    expect(header).toContain('background: var(--surface)')
    expect(header).toContain('color: var(--texte)')
    expect(header).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i)
    expect(rule('.side-panel-mark')).toContain('background: var(--accent-doux)')
  })
})
