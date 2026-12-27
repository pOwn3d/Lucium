// The row « Carte graphique » of Outils et extensions, drawn with no window: only where the engine can act on the choice.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => null }))

import { WebToolsSettings } from './WebToolsSettings'

const html = (platform: string, arch: string): string =>
  renderToStaticMarkup(createElement(WebToolsSettings, { snapshot: { platform, engine: { arch }, state: { settings: defaultSettings() } } as never, update: () => undefined }))

describe('the row of the graphics card', () => {
  it('is drawn on Windows and on an Intel Mac, on « Automatique »', () => {
    for (const drawn of [html('win32', 'x64'), html('darwin', 'x64')]) {
      expect(drawn).toContain('Carte graphique')
      expect(drawn).toContain('Automatique')
    }
  })

  it('is not drawn under Linux nor on a Mac with Apple silicon', () => {
    for (const drawn of [html('linux', 'x64'), html('darwin', 'arm64')]) expect(drawn).not.toContain('Carte graphique')
  })
})
