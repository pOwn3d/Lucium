// The shadow of the text of the list (« Ombre du texte ») is black (tokens.css `--text-halo`): it helps light letters over a picture, and blurs dark ones
// (card 2062: the title of the tab on screen, dark on its own opaque pill, was unreadable over a video).

import { describe, expect, it } from 'vitest'
import { haloHelps, TEXT_COLORS } from '@shared/space-media'
import type { SpaceBackground } from '@shared/space-media'
import sidebarCss from './sidebar.css?raw'
import sidebarSource from './Sidebar.tsx?raw'
import tokensCss from './tokens.css?raw'

const css = sidebarCss.replace(/\/\*[\s\S]*?\*\//g, '')
const video: SpaceBackground = { type: 'video', value: 'a.mp4', textHalo: true }

describe('the shadow of the text (card 2062)', () => {
  it('is drawn under light letters, chosen or given by the tone or the veil', () => {
    for (const textColor of TEXT_COLORS.slice(0, 3)) expect(haloHelps({ ...video, textColor }), textColor).toBe(true)
    expect(haloHelps({ ...video, tone: 'light' })).toBe(true)
    expect(haloHelps({ ...video, veilColor: '#0b0c12' })).toBe(true)
  })

  it('is never drawn under dark letters', () => {
    for (const textColor of TEXT_COLORS.slice(3)) expect(haloHelps({ ...video, textColor }), textColor).toBe(false)
    expect(haloHelps({ ...video, tone: 'dark' })).toBe(false)
    expect(haloHelps({ ...video, veilColor: '#f4f4f6' })).toBe(false)
  })

  it('stays a choice: none without it, and the theme ink is left to the stylesheet', () => {
    expect(haloHelps({ ...video, textHalo: undefined, textColor: '#ffffff' })).toBe(false)
    expect(haloHelps(video)).toBe(true)
    expect(haloHelps(undefined)).toBe(false)
  })

  it('is what the sidebar asks', () => {
    expect(sidebarSource).toContain("haloHelps(bg) ? 'text-halo' : ''")
  })

  it('leaves the title of the tab on screen bare: its ground is its own, not the picture', () => {
    expect(css).toMatch(/\.sidebar\.text-halo \.tab\.active \.tab-title\s*\{\s*text-shadow:\s*none;\s*\}/)
  })

  it('is transparent in the light scheme when the letters are the ones of the theme', () => {
    expect(css).toMatch(/\.sidebar\.text-halo:not\(\.custom-text\)\s*\{\s*--text-halo:\s*var\(--text-halo-theme\)/)
    expect(tokensCss).toMatch(/--text-halo-theme:\s*light-dark\(transparent, /)
  })
})
