// The text of the sidebar over a video (card 2062): an even veil behind the bar and no shadow of the text, which blurred the letters; the pill of the tab on
// screen is dark under light letters; a video of Lucium is never drawn under the veil its measure needs.

import { describe, expect, it } from 'vitest'
import { builtinBackground, builtinVeilFloor, builtinVideoFile, drawnBackground } from '@shared/builtin-backgrounds'
import { cleanSpaceBackground, type SpaceBackground } from '@shared/space-media'
import sidebarCss from './sidebar.css?raw'
import sidebarSource from './Sidebar.tsx?raw'

const css = sidebarCss.replace(/\/\*[\s\S]*?\*\//g, '')
const island = builtinVideoFile('ile-flottante')
const drawn = (background: SpaceBackground) => drawnBackground(background, 'darwin')!

describe('the text over a video (card 2062)', () => {
  it('has no shadow: not in the sheet, not in the sidebar, and a saved one is dropped', () => {
    expect(css).not.toMatch(/text-shadow|text-halo/)
    expect(sidebarSource).not.toContain('text-halo')
    expect(cleanSpaceBackground({ type: 'video', value: 'a.mp4', textHalo: true })).toEqual({ type: 'video', value: 'a.mp4' })
  })

  it('puts the tab on screen on a dark pill over a video with light letters, with light ink', () => {
    const rule = css.match(/\.sidebar:has\(\.sidebar-background\.video\.text-light, \.space-background\.video\.text-light\) \.tab\.active:not\(\.private-tab\)\s*\{([^}]*)\}/)
    expect(rule?.[1]).toContain('--sb-text: var(--tone-on-dark)')
    expect(rule?.[1]).toContain('background: color-mix(in srgb, var(--veil-dark) 55%, transparent)')
  })

  it('draws the first look of a video, saved with its space, as the present one: an even veil at its floor', () => {
    const firstLook: SpaceBackground = { type: 'video', value: island, muted: true, loop: true, veilColor: '#0b0c12', veilShape: 'text', veil: 65, textColor: '#ffffff' }
    expect(drawn(firstLook)).toEqual(builtinBackground(island))
    expect(drawn(firstLook).veil).toBe(35)
  })

  it('raises a veil set under the floor, or none, and keeps a stronger one', () => {
    expect(drawn({ type: 'video', value: island, veilColor: '#14213d', veil: 10, textColor: '#ffffff' })).toMatchObject({ veilColor: '#14213d', veil: 35 })
    expect(drawn({ type: 'video', value: island })).toMatchObject({ veilColor: '#0b0c12', veil: 35, textColor: '#ffffff' })
    const strong: SpaceBackground = { type: 'video', value: island, veilColor: '#0b0c12', veil: 80, textColor: '#ffffff' }
    expect(drawn(strong)).toBe(strong)
  })

  it('draws an even veil, at the floor or above, for a veil on the text side set by hand', () => {
    for (const [saved, veil] of [[10, 35], [35, 35], [40, 40]] as const) {
      const background: SpaceBackground = { type: 'video', value: island, veilColor: '#0b0c12', veilShape: 'text', veil: saved, textColor: '#ffffff' }
      expect(drawn(background), `veil ${saved}`).toEqual({ type: 'video', value: island, veilColor: '#0b0c12', veil, textColor: '#ffffff' })
    }
  })

  it('imposes nothing under dark letters, or on a file of the person', () => {
    const dark: SpaceBackground[] = [{ type: 'video', value: island, veilColor: '#f4f4f6', veil: 10 }, { type: 'video', value: island, textColor: '#0b0c12' }, { type: 'video', value: island, tone: 'dark' }, { type: 'video', value: 'a.mp4', veil: 0 }]
    for (const background of dark) {
      expect(drawn(background)).toBe(background)
      expect(builtinVeilFloor(background)).toBe(0)
    }
  })
})
