// The JSON panel rendered to markup (no window): its first screen, the names of its actions, and that what it shows is never written as HTML.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { JsonPanel } from './JsonPanel'

afterEach(() => vi.unstubAllGlobals())

const render = (): string => {
  vi.stubGlobal('window', { lucium: {} })
  return renderToStaticMarkup(createElement(JsonPanel))
}

describe('JsonPanel', () => {
  it('is a small editor with its own class: Formater is the main action, Fermer the other, Effacer on the left', () => {
    setLanguage('fr')
    const markup = render()
    expect(markup).toMatch(/<form class="lu lu-sheet sh json-panel"[^>]*role="dialog"/)
    expect(markup).toContain(`<h2`)
    expect(markup).toContain(t('json-panel.titre'))
    expect(markup).toMatch(/<button type="submit" class="lu lu-btn primary">Formater<\/button>/)
    expect(markup).toContain('>Fermer</button>')
    expect(markup).toMatch(/<span class="lu-foot-start"><button[^>]*>Effacer<\/button>/)
  })

  it('opens on the empty state: nothing to format, Copier and Compacter inert, the field in focus and told to take a paste', () => {
    setLanguage('fr')
    const markup = render()
    expect(markup).toContain('Rien à formater')
    expect(markup).toMatch(/aria-disabled="true"[^>]*>(<span class="lu-icon"[^>]*><svg[\s\S]*?<\/svg><\/span>)?Copier</)
    expect(markup).toMatch(/aria-disabled="true"[^>]*>Compacter</)
    expect(markup).toContain('data-autofocus')
    expect(markup).toContain(`placeholder="${t('json-panel.saisie-placeholder')}"`)
    expect(markup).not.toContain('role="alert"')
  })

  it('offers the three indentations as radios, 2 spaces being the one checked', () => {
    setLanguage('en')
    const markup = render()
    const radios = [...markup.matchAll(/<button[^>]*role="radio"[^>]*aria-checked="(true|false)"[^>]*>([^<]*)</g)].map(([, checked, label]) => [label, checked])
    expect(radios).toEqual([['2 spaces', 'true'], ['4 spaces', 'false'], ['Tab', 'false']])
  })

  it('writes what it shows as text (a value of a field, a text node), never as HTML', () => {
    const source = readFileSync(new URL('./JsonPanel.tsx', import.meta.url), 'utf8')
    expect(source).not.toMatch(/dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML/)
  })
})
