// @vitest-environment happy-dom
// The empty window of § 11 and § 4.13: the name of the space, « Rien d'ouvert pour l'instant. », three actions and the link to the questions that set
// up the rest. Drawn without a window; the buttons are pressed through their handlers.

import { afterAll, describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { setLanguage, t } from '@shared/i18n'
import { DISCOVER_REQUEST } from '@shared/discover'
import { GUIDED_SETUP_REQUEST } from '@shared/settings-guide'
import type { OverlayRequest } from '@shared/ipc'
import { EmptyWindow } from './EmptyWindow'
import emptyCss from './empty-window.css?raw'

afterAll(() => setLanguage('fr'))

function draw(newTabKeys: string | null = '⌘T') {
  const opened: OverlayRequest[] = []
  const root = document.createElement('div')
  root.innerHTML = renderToStaticMarkup(createElement(EmptyWindow, { spaceName: 'Travail', newTabKeys, open: (request) => opened.push(request) }))
  return { root, opened }
}

describe('the empty window', () => {
  it('names the space, says that nothing is open, and offers a new tab with its shortcut, the import and « Découvrir Lucium », then the link', () => {
    setLanguage('fr')
    const { root } = draw()
    expect(root.querySelector('h3')?.textContent).toBe('Travail')
    expect(root.querySelector('p')?.textContent).toBe(t('empty-window.rien-d-ouvert'))
    const buttons = [...root.querySelectorAll('button')]
    expect(buttons.map((button) => button.getAttribute('data-action'))).toEqual(['new-tab', 'import', 'discover', 'guide'])
    expect(buttons[0]!.textContent).toBe(`${t('empty-window.nouvel-onglet')}⌘T`)
    expect(buttons[3]!.textContent).toBe('Régler le reste en quelques questions…')
    // The three actions are secondary buttons (§ 4.13), the questions a text link.
    expect(buttons.map((button) => button.className)).toEqual(['lu lu-btn secondary', 'lu lu-btn secondary', 'lu lu-btn secondary', 'lu lu-btn text'])
  })

  it('draws no keycap when the command has no shortcut', () => {
    const { root } = draw(null)
    expect(root.querySelector('.empty-window-keys')).toBeNull()
    expect(root.querySelector('[data-action="new-tab"]')?.textContent).toBe(t('empty-window.nouvel-onglet'))
  })

  it('opens what each action names: the command bar for a new tab, the import, « Découvrir Lucium » and the questions', () => {
    const opened: OverlayRequest[] = []
    const element = EmptyWindow({ spaceName: 'Travail', newTabKeys: '⌘T', open: (request) => opened.push(request) })
    const handlers: Array<() => void> = []
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!node || typeof node !== 'object' || !('props' in node)) return
      const props = (node as { props: Record<string, unknown> }).props
      if (typeof props['dataAction'] === 'string' && typeof props['onClick'] === 'function') handlers.push(props['onClick'] as () => void)
      for (const value of Object.values(props)) walk(value)
    }
    walk(element)
    for (const handler of handlers) handler()
    expect(opened).toEqual([{ panel: 'commandbar', mode: 'new', initial: '' }, { panel: 'import' }, DISCOVER_REQUEST, GUIDED_SETUP_REQUEST])
  })

  it('speaks the language of the interface', () => {
    setLanguage('en')
    const { root } = draw()
    expect(root.textContent).toContain('Nothing open yet.')
    expect(root.textContent).toContain('Import from a browser')
    expect(root.textContent).not.toMatch(/Rien|Importer|Régler/)
    setLanguage('es')
    expect(draw().root.textContent).toContain('Nada abierto por ahora.')
    setLanguage('fr')
  })
})

describe('the page area of a window with no tab (spec § 19.12)', () => {
  it('is the ground of the window, not the colour of the space, which stays in the sidebar', () => {
    expect(/\.empty-window \{[^}]*background: var\(--fenetre\)/.test(emptyCss)).toBe(true)
    expect(emptyCss).not.toMatch(/--espace/)
  })
})
