// « Bandeau de cookies » in the site panel: with no banner on the page it says so once, and offers nothing to show.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))

import { CookieBannerPanel } from './CookieBannerPanel'

const panel = (cookieBanner?: { state: string; at: number }): string => {
  const state = createInitialState({ now: 0, newId: () => 'x' })
  holder.snapshot = { state: { ...state, settings: { ...state.settings, blockCookieBanners: true, refuseCookieBanners: true } }, runtime: { tabs: cookieBanner ? { t: { cookieBanner } } : {} } }
  return renderToStaticMarkup(createElement(CookieBannerPanel, { url: 'https://exemple.fr/', tabId: 't', privateTab: false }))
}

describe('the cookie banner of the site panel', () => {
  it('says « Aucun sur cette page » once, with no line under it and no button to show a banner', () => {
    const markup = panel()
    expect(markup).toContain('Aucun sur cette page')
    expect(markup).not.toContain('<p>')
    expect(markup).not.toContain('Afficher le bandeau')
  })

  it('offers to show the banner there was', () => {
    const markup = panel({ state: 'refused', at: 0 })
    expect(markup).toContain('<p>')
    expect(markup).toContain('Afficher le bandeau')
  })
})
