// The controls of a video behind the space (BackgroundVideoControls.tsx), drawn to markup: they show only for a video, say what a click does, and write
// the space's background with Pause / Lire or with « Toujours lire ».

import sidebarCss from './sidebar.css?raw'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { stillReason, type SpaceBackground, type StillReason } from '@shared/space-media'
import { elementsOf, type Element } from './render.test-support'

const holder = vi.hoisted(() => ({ asked: [] as unknown[] }))
vi.mock('./api', () => ({ api: () => ({ dispatch: (action: unknown) => void holder.asked.push(action) }) }))

import { BackgroundVideoControls } from './BackgroundVideoControls'
import { frenchSpaces } from '@shared/french-typography'

beforeEach(() => {
  setLanguage('fr')
  holder.asked = []
})

const video: SpaceBackground = { type: 'video', value: 'v.mp4' }
const draw = (background: SpaceBackground | undefined, still: StillReason | null = null, saving?: boolean, autoPause?: 'capture' | 'load', platform?: string) => {
  const tree = createElement(BackgroundVideoControls, { space: { id: 's1', background }, still, ...(platform ? { platform } : {}), ...(saving === undefined ? {} : { saving }), ...(autoPause ? { autoPause } : {}) })
  return { markup: renderToStaticMarkup(tree), buttons: elementsOf(tree).filter((el: Element) => el.type === 'button') }
}

describe('the controls of a video behind the space', () => {
  it('show only for a video', () => {
    expect(draw(undefined).markup).toBe('')
    expect(draw({ type: 'image', value: 'p.png' }).markup).toBe('')
    expect(draw({ type: 'color', value: '#112233' }).markup).toBe('')
    expect(draw(video).markup).toContain('aria-label="Vidéo de fond"')
  })

  it('pause a video that plays, and play one that is paused, by its space', () => {
    ;(draw(video).buttons[0]!.props['onClick'] as () => void)()
    expect(holder.asked).toEqual([{ type: 'space/update', id: 's1', patch: { background: { ...video, paused: true } } }])
    expect(draw({ ...video, paused: true }).markup).toContain('aria-label="Lire la vidéo de fond"')
  })

  it('play the video all the time at a click on « Toujours lire », and say so', () => {
    const { markup, buttons } = draw(video)
    expect(markup).toContain('aria-pressed="false"')
    expect(markup).toContain('aria-label="Toujours lire la vidéo de fond"')
    ;(buttons[1]!.props['onClick'] as () => void)()
    expect(holder.asked).toEqual([{ type: 'space/update', id: 's1', patch: { background: { ...video, paused: false, playUnfocused: true } } }])
    expect(draw({ ...video, playUnfocused: true }).markup).toContain('aria-pressed="true"')
  })

  it('play a paused video at a click on « Toujours lire », for good: one click, and it turns all the time', () => {
    for (const background of [{ ...video, paused: true }]) {
      holder.asked = []
      const { markup, buttons } = draw(background)
      // Paused, it does not turn all the time, whatever its space said before.
      expect(markup).toContain('aria-pressed="false"')
      expect(buttons[1]!.props['disabled']).toBeUndefined()
      ;(buttons[1]!.props['onClick'] as () => void)()
      expect(holder.asked).toEqual([{ type: 'space/update', id: 's1', patch: { background: { ...video, paused: false, playUnfocused: true } } }])
    }
  })

  it('let the video stop again behind other windows at a second click', () => {
    ;(draw({ ...video, paused: false, playUnfocused: true }).buttons[1]!.props['onClick'] as () => void)()
    expect(holder.asked).toEqual([{ type: 'space/update', id: 's1', patch: { background: { ...video, paused: false } } }])
  })
})

describe('the « Toujours lire » button of a video that plays', () => {
  it('says the video stops behind other windows, or that it turns all the time', () => {
    const tip = (markup: string): string => /aria-label="Toujours lire la vidéo de fond"[^>]*data-tip="([^"]*)"/.exec(markup)?.[1] ?? ''
    expect(tip(draw(video).markup)).toContain('La vidéo s’arrête quand Lucium n’est pas au premier plan')
    expect(tip(draw({ ...video, playUnfocused: true }).markup)).toContain(frenchSpaces('Toujours lire : la vidéo tourne'))
  })
})

describe('a still picture', () => {
  const pill = (still: StillReason, platform?: string) => draw({ ...video, paused: false }, still, false, undefined, platform)

  it('has one pill « Image fixe » instead of the two buttons, and only its tooltip says why (planche FV02)', () => {
    for (const [still, platform, why] of [
      ['system', 'darwin', 'Image fixe : « Réduire les animations » est activé dans macOS.'],
      ['system', 'win32', 'Image fixe : « Afficher les animations » est coupé dans Windows.'],
      ['system', 'linux', 'Le système demande moins d’animations.'],
      ['energy', 'darwin', 'Image fixe : le Mac est en mode économie d’énergie (ou sa batterie est faible). La vidéo reprend quand il en sort.'],
      ['energy', 'win32', 'Image fixe : le mode économie d’énergie de Windows est activé. La vidéo reprend quand il en sort.'],
      ['lucium', 'darwin', 'Image fixe : les animations sont réduites dans les réglages de Lucium.'],
      ['saver', 'darwin', 'Image fixe : le mode économie de batterie de Lucium est activé. La vidéo reprend quand il en sort.']
    ] as const) {
      const { markup, buttons } = pill(still, platform)
      expect(buttons).toHaveLength(0)
      expect(markup).toContain('>Image fixe</span>')
      expect(markup).toContain(`data-tip="${frenchSpaces(why)}"`)
      // A screen reader reads the reason as the name of the pill…
      expect(markup).toContain(`role="img" aria-label="${frenchSpaces(platform === 'linux' ? 'Image fixe, le système demande moins d’animations.' : why)}"`)
      // …and the Tab key passes by: there is nothing to press.
      expect(markup).not.toContain('tabindex')
    }
  })

  it('says the Mac saves energy when Lucium’s own mode is not what holds it', () => {
    expect(stillReason({ systemReducesMotion: false, forceReduceMotion: false, saverStill: true, saverMode: false })).toBe('energy')
  })

  it('is told in English and in Spanish too', () => {
    setLanguage('en')
    expect(pill('system').markup).toContain('>Still image</span>')
    setLanguage('es')
    expect(pill('system').markup).toContain('>Imagen fija</span>')
  })

  it('says the system first, then Lucium, then the battery saver, and nothing when none holds', () => {
    expect(stillReason({ systemReducesMotion: true, forceReduceMotion: true, saverStill: true })).toBe('system')
    expect(stillReason({ systemReducesMotion: false, forceReduceMotion: true, saverStill: true })).toBe('lucium')
    expect(stillReason({ systemReducesMotion: false, forceReduceMotion: false, saverStill: true })).toBe('saver')
    expect(stillReason({ systemReducesMotion: false, forceReduceMotion: false, saverStill: false })).toBeNull()
  })
})

describe('the controls of a video held still by a call or by a load', () => {
  const tipOfAlways = (markup: string): string => /aria-label="Toujours lire la vidéo de fond"[^>]*data-tip="([^"]*)"/.exec(markup)?.[1] ?? ''

  it('say which of the two holds it, on the « Toujours lire » button', () => {
    expect(tipOfAlways(draw(video, null, true, 'capture').markup)).toBe('En pause pendant l’appel, reprend tout seul')
    expect(tipOfAlways(draw(video, null, true, 'load').markup)).toBe('En pause tant que le Mac est très sollicité')
  })

  it('do not blame them for a video the space holds still', () => {
    expect(tipOfAlways(draw({ ...video, paused: true }, null, true, 'capture').markup)).not.toContain('appel')
  })

  it('say it in English too', () => {
    setLanguage('en')
    expect(/aria-label="Always play the background video"[^>]*data-tip="([^"]*)"/.exec(draw(video, null, true, 'load').markup)?.[1]).toBe('Paused while the Mac is heavily loaded')
  })
})

// The words were on `data-tip` but no rule drew them: the sheet drew bubbles under the footer only, and these controls stand above it (trial run 1.1.27).
describe('the bubble of the controls of a video', () => {
  const css = sidebarCss.replace(/\/\*[\s\S]*?\*\//g, '')
  const body = (selector: string): string => css.split('}').map((rule) => rule.split('{')).find(([head]) => head!.split(',').some((one) => one.trim() === selector))?.[1] ?? ''

  it('is drawn from data-tip, hidden at rest, above its control, wrapped within the sidebar', () => {
    const bubble = body('.sidebar .bg-video-controls [data-tip]::after')
    expect(bubble).toContain('content: attr(data-tip)')
    expect(bubble).toContain('opacity: 0')
    expect(bubble).toContain('bottom: calc(100% + ')
    expect(bubble).toContain('white-space: normal')
    expect(bubble).toContain('max-width: calc(var(--sidebar-width, 280px) - 20px)')
    expect(body('.sidebar .bg-video-controls [data-tip]')).toContain('position: relative')
  })

  it('shows under the pointer and on the focus of the keyboard', () => {
    expect(body('.sidebar .bg-video-controls [data-tip]:hover::after')).toContain('opacity: 1')
    expect(body('.sidebar .bg-video-controls [data-tip]:focus-visible::after')).toContain('opacity: 1')
  })
})
