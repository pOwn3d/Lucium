// Settings › « Effacer certains sites en partant »: with its switch off, what depends on it (the list, the field, the two other switches) is greyed and indented.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UiSnapshot } from '@shared/ipc'
import { defaultSettings } from '@shared/model'
import { ClearOnCloseSettings } from './SitePrivacySettings'

beforeEach(() => vi.stubGlobal('window', { lucium: {} }))
afterEach(() => vi.unstubAllGlobals())

function group(enabled: boolean): string {
  const settings = { ...defaultSettings(), siteDataClearOnCloseEnabled: enabled, siteDataClearOnQuit: true, siteDataClearOnClose: ['exemple.org'] }
  const html = renderToStaticMarkup(createElement(ClearOnCloseSettings, { snapshot: { state: { settings } } as unknown as UiSnapshot, update: () => {} }))
  const from = html.indexOf('Effacer à la fermeture du dernier onglet du site')
  return html.slice(from)
}

const fieldOf = (html: string): string => /<input[^>]*aria-label="Site à effacer à la fermeture"[^>]*>/.exec(html)![0]
const removeOf = (html: string): string => /<button[^>]*aria-label="Retirer exemple\.org"[^>]*>/.exec(html)![0]

describe('what depends on « Effacer à la fermeture du dernier onglet du site »', () => {
  it('is greyed and indented while the switch is off', () => {
    const html = group(false)
    expect(fieldOf(html)).toContain('disabled')
    expect(removeOf(html)).toContain('disabled')
    expect(html).toContain('pref-row pref-form pref-sub')
    expect(html).toContain('pref-row pref-sub pref-off')
    expect(html.match(/pref-check[^"]* pref-sub/g)).toHaveLength(2)
  })

  it('can be used while the switch is on, still indented', () => {
    const html = group(true)
    expect(fieldOf(html)).not.toContain('disabled')
    expect(removeOf(html)).not.toContain('disabled')
    expect(html).not.toContain('pref-off')
    expect(html).toContain('pref-row pref-form pref-sub')
  })
})
