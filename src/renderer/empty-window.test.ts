// @vitest-environment happy-dom
// The empty window of § 4.13: the name of the space, « Rien d'ouvert pour l'instant. » and one action, a new tab. Drawn without a window; the button is
// pressed through its handler.

import { afterAll, describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { setLanguage, t } from '@shared/i18n'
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
  it('names the space, says that nothing is open, and offers a new tab with its shortcut, nothing else', () => {
    setLanguage('fr')
    const { root } = draw()
    expect(root.querySelector('h3')?.textContent).toBe('Travail')
    expect(root.querySelector('p')?.textContent).toBe(t('empty-window.rien-d-ouvert'))
    const buttons = [...root.querySelectorAll('button')]
    expect(buttons.map((button) => button.getAttribute('data-action'))).toEqual(['new-tab'])
    expect(buttons[0]!.textContent).toBe(`${t('empty-window.nouvel-onglet')}⌘T`)
    expect(buttons[0]!.className).toBe('lu lu-btn secondary')
  })

  it('draws no keycap when the command has no shortcut', () => {
    const { root } = draw(null)
    expect(root.querySelector('.empty-window-keys')).toBeNull()
    expect(root.querySelector('[data-action="new-tab"]')?.textContent).toBe(t('empty-window.nouvel-onglet'))
  })

  it('opens the command bar for a new tab', () => {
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
    expect(opened).toEqual([{ panel: 'commandbar', mode: 'new', initial: '' }])
  })

  it('speaks the language of the interface', () => {
    setLanguage('en')
    const { root } = draw()
    expect(root.textContent).toContain('Nothing open yet.')
    expect(root.textContent).toContain('New tab')
    expect(root.textContent).not.toMatch(/Rien|Nouvel/)
    setLanguage('es')
    expect(draw().root.textContent).toContain('Nada abierto por ahora.')
    setLanguage('fr')
  })
})

describe('the empty window of a private window (SPEC § 20.6)', () => {
  function drawPrivate() {
    const opened: OverlayRequest[] = []
    const root = document.createElement('div')
    root.innerHTML = renderToStaticMarkup(createElement(EmptyWindow, { spaceName: 'Travail', newTabKeys: '⌘T', privateWindow: true, open: (request) => opened.push(request) }))
    return { root, opened }
  }

  it('is titled « Navigation privée », says what is not kept, and offers a new private tab with its shortcut, nothing else', () => {
    setLanguage('fr')
    const { root } = drawPrivate()
    expect(root.querySelector('h3')?.textContent).toBe('Navigation privée')
    expect(root.querySelector('p')?.textContent).toBe('L’historique n’est pas enregistré et les cookies sont effacés à la fermeture.')
    const buttons = [...root.querySelectorAll('button')]
    expect(buttons.map((button) => button.getAttribute('data-action'))).toEqual(['new-tab'])
    expect(buttons[0]!.textContent).toBe('Nouvel onglet privé⌘T')
  })

  it('opens the command bar for a new tab, which is private in this window', () => {
    const { root, opened } = drawPrivate()
    const element = EmptyWindow({ spaceName: 'Travail', newTabKeys: null, privateWindow: true, open: (request) => opened.push(request) })
    const found: Array<() => void> = []
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!node || typeof node !== 'object' || !('props' in node)) return
      const props = (node as { props: Record<string, unknown> }).props
      if (typeof props['onClick'] === 'function') found.push(props['onClick'] as () => void)
      for (const value of Object.values(props)) walk(value)
    }
    walk(element)
    found.forEach((handler) => handler())
    expect(opened).toEqual([{ panel: 'commandbar', mode: 'new', initial: '' }])
    expect(root).toBeDefined()
  })

  it('is in the three catalogues and the normal window keeps its own', () => {
    setLanguage('en')
    expect(drawPrivate().root.textContent).toContain('New private tab')
    setLanguage('es')
    expect(drawPrivate().root.textContent).toContain('Nueva pestaña privada')
    setLanguage('fr')
    expect(draw().root.textContent).toContain('Rien d’ouvert')
  })
})

describe('the page area of a window with no tab (spec § 19.12)', () => {
  it('is the ground of the window, not the colour of the space, which stays in the sidebar', () => {
    expect(/\.empty-window \{[^}]*background: var\(--fenetre\)/.test(emptyCss)).toBe(true)
    expect(emptyCss).not.toMatch(/--espace/)
  })
})
