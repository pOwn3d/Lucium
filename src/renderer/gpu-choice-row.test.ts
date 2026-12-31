// The row « Carte graphique » of Outils et extensions, drawn with no window: only where the engine can act on the choice.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { defaultSettings } from '@shared/model'

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => null }))

import { dropDowns } from './render.test-support'
import { WebToolsSettings } from './WebToolsSettings'

const html = (platform: string, arch: string, settings: Record<string, unknown> = {}, more: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(createElement(WebToolsSettings, { snapshot: { platform, engine: { arch }, state: { settings: { ...defaultSettings(), ...settings } }, ...more } as never, update: () => undefined }))

describe('the row of the graphics card', () => {
  it('is drawn on Windows and on an Intel Mac, on « Automatique »', () => {
    for (const drawn of [html('win32', 'x64'), html('darwin', 'x64')]) {
      expect(drawn).toContain('Carte graphique')
      expect(drawn).toContain('Automatique')
    }
  })

  it('is not drawn under Linux nor on a Mac with Apple silicon', () => {
    for (const drawn of [html('linux', 'x64'), html('darwin', 'arm64')]) expect(dropDowns(drawn)).toEqual([])
  })

  it('is greyed, with the reason, while Lucium is to draw without the graphics card', () => {
    const off = html('win32', 'x64', { softwareDrawing: true })
    expect(off).toContain('Sans effet tant que')
    expect(dropDowns(off)[0]!.disabled).toBe(true)
    expect(dropDowns(html('win32', 'x64'))[0]!.disabled).toBe(false)
  })

  it('is left out of a machine with one card, unless a choice is there to take back', () => {
    const one = { singleGraphicsCard: true }
    expect(html('win32', 'x64', {}, one)).not.toContain('Carte graphique</')
    expect(dropDowns(html('win32', 'x64', {}, one))).toEqual([])
    expect(dropDowns(html('win32', 'x64', { gpuChoice: 'low-power' }, one))[0]!.options.map((option) => option.label)).toEqual(['Automatique', 'Économe (intégrée)', 'Puissante (dédiée)'])
  })
})

describe('the restart that a change of drawing waits for', () => {
  it('is offered only while one waits', () => {
    expect(html('win32', 'x64')).not.toContain('Relancer Lucium')
    const waiting = html('win32', 'x64', {}, { graphicsRestartPending: true })
    expect(waiting).toContain('Lucium doit être relancé')
    expect(waiting).toContain('Relancer Lucium')
  })
})

describe('the group these rows are in', () => {
  it.each([['fr', 'Performances'], ['en', 'Performance'], ['es', 'Rendimiento']] as const)('is named by what they act on, in %s: %s', (language, name) => {
    setLanguage(language)
    try {
      expect(html('darwin', 'arm64')).toContain(`<span class="pref-title">${name}</span>`)
    } finally {
      setLanguage('fr')
    }
  })
})
