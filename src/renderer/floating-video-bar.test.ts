// The bar of Lucium's floating video window (FloatingVideoBar.tsx), drawn to markup: a recorded video and a live stream, the small window, the
// sound, the names of the buttons in both languages, the keys they say, and what each button asks of the window.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { FLOATING_COMPACT_WIDTH, type FloatingVideoFacts, type FloatingVideoState } from '@shared/floating-video'
import { elementsOf, type Element } from './render.test-support'
import { frenchSpaces } from '@shared/french-typography'

vi.mock('./api', () => ({ api: () => ({ onFloatingVideoState: () => () => undefined }) }))

const { FloatingVideoView } = await import('./FloatingVideoBar')

const recorded = (over: Partial<FloatingVideoFacts> = {}): FloatingVideoFacts => ({ paused: false, ended: false, muted: false, volume: 0.6, rate: 1, currentTime: 125, duration: 2470, live: false, behindLive: false, protected: false, width: 1920, height: 1080, ...over })
const state = (facts: FloatingVideoFacts | null, over: Partial<FloatingVideoState> = {}): FloatingVideoState => ({ site: 'twitch.tv', pinned: true, fullscreen: false, tabMuted: false, facts, ...over })
const live = (over: Partial<FloatingVideoFacts> = {}) => recorded({ live: true, duration: null, ...over })

const draw = (value: FloatingVideoState | null, width = 640, visible = true) => {
  const act = vi.fn()
  const tree = createElement(FloatingVideoView, { state: value, visible, width, act })
  const elements = elementsOf(tree)
  const button = (label: string) => elements.find((el: Element) => (el.type === 'button' || el.type === 'input') && el.props['aria-label'] === label)
  const click = (label: string) => (button(label)!.props['onClick'] as () => void)()
  const markup = renderToStaticMarkup(tree)
  // The names of the commands, in the order they are drawn (and reached by Tab).
  const names = [...markup.matchAll(/<(?:button|input)\b[^>]*?>/g)].map(([tag]) => /aria-label="([^"]*)"/.exec(tag)?.[1] ?? 'live')
  return { markup, names, act, button, click, elements }
}

beforeEach(() => setLanguage('fr'))
afterEach(() => setLanguage('fr'))

describe('the bar of a recorded video', () => {
  it('has every command in one bar at the foot, in the order of the 1.1.20 bar: play, sound, −10 s and +10 s, then the window’s buttons', () => {
    const { markup, names } = draw(state(recorded()))
    expect(names).toEqual(['Position dans la vidéo', 'Pause', 'Couper le son', 'Volume', frenchSpaces('Reculer de 10 s'), frenchSpaces('Avancer de 10 s'), frenchSpaces('Vitesse de lecture : 1× (cliquer pour changer)'), 'Garder au premier plan', 'Plein écran', 'Revenir à l’onglet', 'Fermer'])
    // Nothing is drawn outside the panel at the foot: no button at the top nor in the middle of the picture.
    expect(markup.slice(0, markup.indexOf('class="fv-foot"'))).not.toMatch(/<(button|input)\b/)
    expect(markup).not.toContain('fv-head')
    expect(markup).not.toContain('fv-middle')
    expect(markup).toContain('<div class="fv-top" aria-hidden="true"></div>')
    expect(markup).toContain(`<span class="fv-time" role="timer" aria-label="${frenchSpaces('Temps écoulé et durée')}">2:05</span>`)
    expect(markup).toContain('−39:05')
    expect(markup).toContain('twitch.tv')
    expect(markup).not.toContain('EN DIRECT')
  })

  it('has a progress bar that goes where it is set, a speed button that goes to the next speed, and no bar for a live stream or a protected video', () => {
    const { button, act, markup } = draw(state(recorded()))
    expect(markup).toContain('aria-valuetext="2:05 / 41:10"')
    ;(button('Position dans la vidéo')!.props['onChange'] as (event: unknown) => void)({ currentTarget: { value: '0.25' } })
    expect(act).toHaveBeenLastCalledWith({ kind: 'seekTo', fraction: 0.25 })
    const rate = draw(state(recorded({ rate: 1.25 })))
    const speed = rate.button(frenchSpaces('Vitesse de lecture : 1,25× (cliquer pour changer)'))!
    ;(speed.props['onClick'] as () => void)()
    expect(rate.act).toHaveBeenLastCalledWith({ kind: 'rate', value: 1.5 })
    for (const facts of [live(), recorded({ protected: true })]) {
      expect(draw(state(facts)).button('Position dans la vidéo')).toBeUndefined()
    }
    expect(draw(state(live())).markup).not.toContain('fv-rate')
  })

  it('has a full-screen button that says what it will do, in both states, and asks the window for it', () => {
    const window = draw(state(recorded()))
    expect(window.button('Plein écran')!.props['aria-pressed']).toBe(false)
    expect(window.button('Plein écran')!.props['title']).toBe(frenchSpaces('Plein écran · F'))
    window.click('Plein écran')
    expect(window.act).toHaveBeenLastCalledWith({ kind: 'fullscreen', on: true })
    const full = draw(state(recorded(), { fullscreen: true }))
    expect(full.button('Plein écran')).toBeUndefined()
    expect(full.button('Quitter le plein écran')!.props['aria-pressed']).toBe(true)
    expect(full.button('Quitter le plein écran')!.props['title']).toBe(frenchSpaces('Quitter le plein écran · Échap'))
    full.click('Quitter le plein écran')
    expect(full.act).toHaveBeenLastCalledWith({ kind: 'fullscreen', on: false })
    setLanguage('en')
    expect(draw(state(recorded())).button('Full screen')).toBeDefined()
    expect(draw(state(recorded(), { fullscreen: true })).button('Leave full screen')).toBeDefined()
    setLanguage('es')
    expect(draw(state(recorded())).button('Pantalla completa')).toBeDefined()
    expect(draw(state(live(), { fullscreen: true })).button('Salir de pantalla completa')).toBeDefined()
  })

  it('says whether the window is pinned, and asks to pin and to close it', () => {
    expect(draw(state(recorded())).button('Garder au premier plan')!.props['aria-pressed']).toBe(true)
    expect(draw(state(recorded(), { pinned: false })).button('Garder au premier plan')!.props['aria-pressed']).toBe(false)
    const { click, act } = draw(state(recorded()))
    click('Garder au premier plan')
    click('Fermer')
    expect(act.mock.calls.map(([command]) => command)).toEqual([{ kind: 'pin' }, { kind: 'close' }])
  })

  it('has a layer over the whole window, under the bar, that moves the window from any part of the video, and the handle at the top as before', () => {
    const { markup } = draw(state(recorded()))
    expect(markup).toMatch(/^<div class="fv shown"><div class="fv-grab" aria-hidden="true"><\/div><div class="fv-shade" aria-hidden="true"><\/div><div class="fv-top"/)
    // The bar comes after the layer, so its buttons and its slider are above it: pressing them never moves the window.
    expect(markup.indexOf('class="fv-grab"')).toBeLessThan(markup.indexOf('class="fv-bar"'))
  })

  it('moves the window while the video is held: where the pointer is on the screen goes to the window, from the press to the release', () => {
    const { elements, act } = draw(state(recorded()))
    const grab = elements.find((el: Element) => el.props['className'] === 'fv-grab')!
    const captured = new Set<number>()
    const target = { setPointerCapture: (id: number) => captured.add(id) }
    const event = (over: Record<string, unknown>) => ({ button: 0, pointerId: 7, screenX: 0, screenY: 0, currentTarget: target, ...over })
    const handler = (name: string) => grab.props[name] as (event: unknown) => void
    // A move with no press first (the pointer only passes over the video) moves nothing.
    handler('onPointerMove')(event({ screenX: 5, screenY: 5 }))
    expect(act).not.toHaveBeenCalled()
    handler('onPointerDown')(event({ screenX: 300, screenY: 200 }))
    handler('onPointerMove')(event({ screenX: 320, screenY: 190 }))
    handler('onPointerUp')(event({ screenX: 330, screenY: 185 }))
    expect(act.mock.calls.map(([command]) => command)).toEqual([
      { kind: 'drag', phase: 'start', x: 300, y: 200 },
      { kind: 'drag', phase: 'move', x: 320, y: 190 },
      { kind: 'drag', phase: 'end', x: 330, y: 185 }
    ])
    // The pointer was captured for the drag; after the release, a lost capture adds nothing.
    expect([...captured]).toEqual([7])
    handler('onLostPointerCapture')(event({ screenX: 330, screenY: 185 }))
    expect(act).toHaveBeenCalledTimes(3)
  })

  it('does not move the window for another button than the main one, and ends the drag when the pointer is lost', () => {
    const { elements, act } = draw(state(recorded()))
    const grab = elements.find((el: Element) => el.props['className'] === 'fv-grab')!
    const captured = new Set<number>()
    const target = { setPointerCapture: (id: number) => captured.add(id) }
    const event = (over: Record<string, unknown>) => ({ button: 0, pointerId: 7, screenX: 10, screenY: 10, currentTarget: target, ...over })
    const handler = (name: string) => grab.props[name] as (event: unknown) => void
    handler('onPointerDown')(event({ button: 2 }))
    expect(act).not.toHaveBeenCalled()
    handler('onPointerDown')(event({}))
    // Another pointer than the one held (a second finger) moves nothing.
    handler('onPointerMove')(event({ pointerId: 8, screenX: 99, screenY: 99 }))
    handler('onLostPointerCapture')(event({ screenX: 40, screenY: 41 }))
    handler('onPointerMove')(event({ screenX: 60, screenY: 61 }))
    expect(act.mock.calls.map(([command]) => command)).toEqual([
      { kind: 'drag', phase: 'start', x: 10, y: 10 },
      { kind: 'drag', phase: 'end', x: 40, y: 41 }
    ])
  })

  it('is a named group, not a toolbar: ← and → seek the video, so they cannot go from button to button as a toolbar promises', () => {
    const { markup } = draw(state(recorded()))
    expect(markup).not.toContain('role="toolbar"')
    expect(markup).toMatch(/<div class="fv-bar" role="group" aria-label="Commandes[^"]*"/)
  })

  it('says each key in the name the pointer shows, and to assistive technologies', () => {
    const { button } = draw(state(recorded()))
    expect(button('Pause')!.props['title']).toBe('Pause · barre d’espace')
    expect(button('Pause')!.props['aria-keyshortcuts']).toBe('Space')
    expect(button('Couper le son')!.props['aria-keyshortcuts']).toBe('M')
    expect(button(frenchSpaces('Reculer de 10 s'))!.props['aria-keyshortcuts']).toBe('ArrowLeft')
  })

  it('offers « Lecture » for a paused or ended video, and has no −10 s for a protected one', () => {
    expect(draw(state(recorded({ paused: true }))).button('Lecture')).toBeDefined()
    expect(draw(state(recorded({ ended: true }))).button('Lecture')).toBeDefined()
    expect(draw(state(recorded({ protected: true }))).button('Reculer de 10 s')).toBeUndefined()
  })

  it('asks the window what each button does', () => {
    const { click, act, button } = draw(state(recorded()))
    click('Pause')
    click('Couper le son')
    click(frenchSpaces('Reculer de 10 s'))
    click(frenchSpaces('Avancer de 10 s'))
    click('Revenir à l’onglet')
    ;(button('Volume')!.props['onChange'] as (event: unknown) => void)({ currentTarget: { value: '0.25' } })
    expect(act.mock.calls.map(([command]) => command)).toEqual([{ kind: 'toggle' }, { kind: 'mute' }, { kind: 'seek', seconds: -10 }, { kind: 'seek', seconds: 10 }, { kind: 'back' }, { kind: 'volume', value: 0.25 }])
  })
})

describe('the sheet of the window', () => {
  const css = readFileSync(new URL('./floating-video.css', import.meta.url), 'utf8')
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => ({ selector: selector!.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body: body! }))

  // A draggable region takes the mouse events of what it covers: over the whole video, the pointer moving would no longer show the bar.
  it('has no draggable region but the handle at the top, and keeps the buttons and the slider of the bar out of any', () => {
    expect(rules.filter((rule) => /-webkit-app-region:\s*drag/.test(rule.body)).map((rule) => rule.selector)).toEqual(['.fv-top'])
    expect(rules.find((rule) => rule.selector === '.fv-bar button,\n.fv-bar input')?.body).toMatch(/-webkit-app-region:\s*no-drag/)
    expect(rules.find((rule) => rule.selector === '.fv-slider')?.body).toMatch(/-webkit-app-region:\s*no-drag/)
  })

  it('lays the layer that holds the video over the whole window, and never shows a scrollbar', () => {
    expect(rules.find((rule) => rule.selector === '.fv-grab')?.body).toMatch(/position:\s*absolute;\s*inset:\s*0/)
    expect(rules.find((rule) => rule.selector.includes('#root'))?.body).toMatch(/overflow:\s*hidden/)
  })
})

describe('the contrast of the controls over any video', () => {
  const css = readFileSync(new URL('./floating-video.css', import.meta.url), 'utf8')
  const palette = readFileSync(new URL('./palette.css', import.meta.url), 'utf8')
  const rule = (selector: string) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, s, body]) => ({ s: s!.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body: body! })).find((r) => r.s === selector)?.body ?? ''
  // The alpha of a palette token such as --fixed-000000-75 (1 when it has no opacity).
  const alpha = (token: string): number => {
    const found = new RegExp(`${token}:\\s*rgb\\(\\s*0 0 0 / ([0-9.]+)\\)`).exec(palette)
    return found ? Number(found[1]) : 0
  }
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const ratio = (a: number[], b: number[]) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05) }
  const over = (layer: number[], a: number, ground: number[]) => layer.map((v, i) => v * a + ground[i]! * (1 - a))
  const videos: Record<string, number[]> = { white: [255, 255, 255], yellow: [255, 255, 0], black: [0, 0, 0] }

  // Every command is in the panel of the foot (see the order test above), so its ground is the one behind them all.
  it('puts a dark ground of at least 70 % behind the bar, and none of its own that would hide it', () => {
    const token = /var\((--fixed-000000-\d+)\)/.exec(rule('.fv-foot'))?.[1]
    expect(token).toBeDefined()
    expect(alpha(token!)).toBeGreaterThanOrEqual(0.7)
    expect(rule('.fv-icon')).toMatch(/background:\s*transparent/)
    expect(rule('.fv-shade')).not.toContain('--fixed-000000-60')
  })

  it('shades the foot only: nothing darkens the top of the picture, where no command is', () => {
    expect(rule('.fv-shade')).toMatch(/linear-gradient\(180deg, transparent \d+%, var\(--fixed-000000-75\)\)/)
    expect(rule('.fv-foot')).toMatch(/bottom:\s*10px/)
  })

  it('keeps text and icons at 4.5:1 and the track of the progress at 3:1 over a white, a yellow and a black video', () => {
    const ground = alpha(/var\((--fixed-000000-\d+)\)/.exec(rule('.fv-foot'))?.[1] ?? '--none')
    for (const [name, video] of Object.entries(videos)) {
      const pill = over([0, 0, 0], ground, video)
      expect(ratio([255, 255, 255], pill), `text over ${name}`).toBeGreaterThanOrEqual(4.5)
      expect(ratio(over([255, 255, 255], 0.4, pill), pill), `unplayed track over ${name}`).toBeGreaterThanOrEqual(3)
      expect(ratio([255, 255, 255], over([255, 255, 255], 0.2, pill)), `pressed button over ${name}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('the bar of a live stream', () => {
  it('keeps what a stream can use in the same bar: play, sound, the live edge and the window’s buttons', () => {
    const { names } = draw(state(live()))
    expect(names).toEqual(['Pause', 'Couper le son', 'Volume', 'Garder au premier plan', 'Plein écran', 'Revenir à l’onglet', 'Fermer'])
    const behind = draw(state(live({ behindLive: true }))).names
    expect(behind.slice(2, 5)).toEqual(['Volume', 'live', 'Garder au premier plan'])
  })

  it('says « En direct » in place of the time, with no −10 s nor +10 s and no « EN DIRECT » over the picture', () => {
    const { markup, button } = draw(state(live()))
    expect(markup).not.toContain('EN DIRECT')
    expect(markup).toContain('En direct')
    expect(button('Reculer de 10 s')).toBeUndefined()
    expect(button('Avancer de 10 s')).toBeUndefined()
  })

  it('offers « Revenir au direct » in the bar, in place of the time, behind the live edge', () => {
    const { act, markup, elements } = draw(state(live({ behindLive: true })))
    const back = elements.find((el: Element) => el.props['className'] === 'fv-live behind')
    expect(back).toBeDefined()
    expect(markup).toContain('Revenir au direct')
    expect(markup).not.toContain('role="timer"')
    ;(back!.props['onClick'] as () => void)()
    expect(act).toHaveBeenCalledWith({ kind: 'live' })
    expect(draw(state(live())).elements.some((el: Element) => el.props['className'] === 'fv-live behind')).toBe(false)
  })
})

describe('the sound of the bar', () => {
  it('shows the tab’s sound cut, or the video silent, as cut, with the slider at zero', () => {
    for (const value of [state(recorded(), { tabMuted: true }), state(recorded({ muted: true })), state(recorded({ volume: 0 }))]) {
      const { button } = draw(value)
      expect(button('Réactiver le son')).toBeDefined()
      expect(button('Volume')!.props['value']).toBe(0)
    }
    expect(draw(state(recorded())).button('Volume')!.props['value']).toBe(0.6)
  })
})

describe('the small window', () => {
  it('keeps only « Revenir à l’onglet », pause, the sound and the close button', () => {
    const { button, markup } = draw(state(live()), FLOATING_COMPACT_WIDTH - 1)
    for (const label of ['Pause', 'Couper le son', 'Revenir à l’onglet', 'Fermer']) expect(button(label), label).toBeDefined()
    for (const label of ['Volume', 'Garder au premier plan', 'Reculer de 10 s']) expect(button(label), label).toBeUndefined()
    expect(markup).not.toContain('class="fv-line"')
    expect(markup.slice(0, markup.indexOf('class="fv-foot"'))).not.toMatch(/<(button|input)\b/)
    expect(markup).toContain('class="fv shown compact"')
  })
})

describe('the bar before the video is read', () => {
  it('says it is looking for it, and can only go back or close', () => {
    const { button, markup } = draw(state(null))
    expect(markup).toContain('Recherche de la vidéo…')
    expect(markup).toContain('Lancez la lecture dans la page si rien n’apparaît.')
    expect(markup).toContain('class="fv-search" role="status"')
    expect(button('Lecture')!.props['disabled']).toBe(true)
    expect(button('Revenir à l’onglet')!.props['disabled']).toBeUndefined()
  })

  it('says it as the other notices of Lucium: the same ground, ink, height and size of text', () => {
    const css = readFileSync(new URL('./floating-video.css', import.meta.url), 'utf8')
    const own = /\.fv-search \{([^}]*)\}/.exec(css)![1]!
    const message = /\.lu-message \{([^}]*)\}/.exec(readFileSync(new URL('./ui/ui.css', import.meta.url), 'utf8'))![1]!
    for (const same of ['background: var(--avis)', 'color: var(--avis-texte)', 'border-radius: 10px', 'box-shadow: var(--ombre), inset 0 0 0 1px var(--avis-contour)']) {
      expect(message, same).toContain(same)
      expect(own, same).toContain(same)
    }
    expect(own).toContain('font-size: var(--t-texte)')
  })

  it('is hidden until the pointer moves: no « shown » class', () => {
    expect(draw(state(recorded()), 640, false).markup).toContain('class="fv"')
  })
})

describe('the bar in English', () => {
  it('names its buttons in the language of the interface', () => {
    setLanguage('en')
    const { button, markup } = draw(state(live()))
    for (const label of ['Pause', 'Mute', 'Volume', 'Back to tab', 'Keep on top', 'Close']) expect(button(label), label).toBeDefined()
    expect(markup).toContain('Live')
    expect(button('Pause')!.props['title']).toBe('Pause · Space bar')
  })
})

describe('the foot of the bar', () => {
  it('names the video by the title of its tab, between the two times, and by the site without one (planche A01)', () => {
    expect(draw(state(recorded(), { title: 'Le phare et la marée' })).markup).toContain('<span class="fv-site" title="Le phare et la marée">Le phare et la marée</span>')
    expect(draw(state(recorded())).markup).toContain('<span class="fv-site" title="twitch.tv">twitch.tv</span>')
  })
})
