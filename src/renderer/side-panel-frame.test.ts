// @vitest-environment happy-dom
// The header of the panel docked beside the page (design handoff § 14): 36 px, on --surface so that it follows the theme, the mark of the extension, its name and
// a close button of the new interface. It used to be a dark strip written in two colours, whatever the theme.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { click, installBridge, mount } from './dom.test-support'
import { t } from '@shared/i18n'
import { SIDE_PANEL_HEADER_HEIGHT, WEB_PANEL_HEADER_HEIGHT } from '@shared/ipc'
import { defaultSettings } from '@shared/model'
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

describe('the header of a web panel (board B13)', () => {
  const nav = { address: 'agenda.example', space: 'Perso', canGoBack: false, onBack: noop, onReload: noop, onOpenInTab: noop }
  const html = renderToStaticMarkup(createElement(SidePanelFrame, { name: 'Agenda', width: 380, margin: 8, panelAtLeft: false, onClose: noop, onWidth: noop, sites: { items: [{ id: 'a', title: 'Agenda' }], openId: 'a', onOpen: noop }, nav }))

  it('has a second line: back, reload, the address and the name of the space, and « open in a tab » at the top', () => {
    expect(html).toContain(`height:${WEB_PANEL_HEADER_HEIGHT}px`)
    for (const key of ['app.reculer-dans-le-panneau', 'app.actualiser-le-panneau', 'app.ouvrir-le-panneau-dans-un-onglet'] as const) expect(html).toContain(`aria-label="${t(key)}"`)
    expect(html).toContain('<span class="side-panel-address">agenda.example</span>')
    expect(html).toContain(t('app.panneau-de-l-espace-name', { name: 'Perso' }))
    // Nothing to go back to yet: the button says so instead of doing nothing.
    expect(html).toMatch(new RegExp(`aria-label="${t('app.reculer-dans-le-panneau')}" aria-disabled="true"`))
  })

  it('is 380 px wide until the person drags its edge', () => {
    expect(defaultSettings().sidePanelWidth).toBe(380)
  })
})

describe('the buttons of a web panel (board B13)', () => {
  it('go back, reload and open the page in a tab', async () => {
    installBridge({ tooltip: () => undefined })
    const nav = { address: 'agenda.example', space: 'Perso', canGoBack: true, onBack: vi.fn(), onReload: vi.fn(), onOpenInTab: vi.fn() }
    const onClose = vi.fn()
    const mounted = mount(createElement(SidePanelFrame, { name: 'Agenda', width: 380, margin: 8, panelAtLeft: false, onClose, onWidth: noop, sites: { items: [{ id: 'a', title: 'Agenda' }], openId: 'a', onOpen: noop }, nav }))
    const press = (key: 'app.reculer-dans-le-panneau' | 'app.actualiser-le-panneau' | 'app.ouvrir-le-panneau-dans-un-onglet') => click(mounted.container.querySelector(`[aria-label="${t(key)}"]`)!)
    // The ✕ is found by its name, as smoke-spaces2.ts finds it: the first button of the header is the tile of a site.
    const header = mounted.container.querySelector('.side-panel-header')!
    expect(header.querySelector('button')!.getAttribute('aria-label')).toBe('Agenda')
    await click(header.querySelector(`button[aria-label="${t('app.fermer-le-panneau')}"]`)!)
    expect(onClose).toHaveBeenCalledOnce()
    await press('app.reculer-dans-le-panneau')
    expect(nav.onBack).toHaveBeenCalledOnce()
    await press('app.actualiser-le-panneau')
    expect(nav.onReload).toHaveBeenCalledOnce()
    await press('app.ouvrir-le-panneau-dans-un-onglet')
    expect(nav.onOpenInTab).toHaveBeenCalledOnce()
    mounted.unmount()
  })
})
