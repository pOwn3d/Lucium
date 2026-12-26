// @vitest-environment happy-dom
// The theme panel of a space: the order of its parts, the « ⋯ » menu that holds « Réinitialiser » and « Couleur du site », and the background section
// (one segment, what belongs to it, « Toujours lire » and « Cadrage » at their defaults).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { Space } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { builtinBackground } from '@shared/builtin-backgrounds'
import type { SpaceBackground } from '@shared/space-media'

const state = createInitialState({ now: 1, newId: () => 'id' })
const sent: unknown[] = []
let background: SpaceBackground | undefined
/** A second space: « Appliquer à tous les espaces » is greyed out with one. */
let second = false
const snapshot = () => ({ state: { ...state, spaces: [{ ...state.spaces[0]!, name: 'Atelier', background }, ...(second ? [{ ...state.spaces[0]!, id: 'second', name: 'Bureau' }] : [])] }, platform: 'darwin', themePreview: null })
const bridge = {
  dispatch: async (action: unknown) => void sent.push(action),
  themeCode: async (request: unknown) => (sent.push(request), { ok: true, message: '' }),
  siteColor: async () => '#336699',
  closeOverlay: async () => void sent.push('close')
}
vi.mock('./api', () => ({ api: () => bridge, useSnapshot: () => snapshot() }))

import { button, click, mount, settle, type Mounted } from './dom.test-support'
import { ThemeBackground } from './ThemeBackground'
import { ThemeEditor } from './ThemeEditor'

let mounted: Mounted | null = null
beforeEach(() => {
  setLanguage('fr')
  sent.length = 0
  background = undefined
  second = false
  ;(window as unknown as { lucium: unknown }).lucium = { spaceBackgroundMedia: async () => ({ ok: false, message: 'absent' }) }
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

const space = (): Space => snapshot().state.spaces[0]!
const section = (own: Partial<Parameters<typeof ThemeBackground>[0]> = {}) => {
  const media: unknown[] = []
  const written: unknown[] = []
  const framed: unknown[] = []
  mounted = mount(createElement(ThemeBackground, { space: space(), color: '#5b6ce0', onMediaChange: (next) => void media.push(next), onBackgroundChange: (next) => void written.push(next), onPositionChange: (x, y) => void framed.push([x, y]), ...own }))
  return { root: mounted.container, media, written, framed }
}
const pressed = (root: Element, group: string) => [...root.querySelectorAll(`[role="group"][aria-label="${group}"] button`)].filter((each) => each.getAttribute('aria-pressed') === 'true').map((each) => each.textContent)

describe('the background of the bar in the theme panel', () => {
  it('shows nothing under « Aucun », and twelve named videos under « Vidéo » without writing anything', async () => {
    const { root, media, written } = section()
    expect(pressed(root, 'Fond de la barre latérale')).toEqual(['Aucun'])
    expect(root.querySelectorAll('.tp-video')).toHaveLength(0)
    await click(button(root, 'Vidéo'))
    expect([...root.querySelectorAll('.tp-video-name')].map((each) => each.textContent)).toEqual(['Aurores', 'Temple', 'Forêt', 'Village', 'Montagnes', 'Cyberpunk', 'Fonds marins', 'Hublot', 'Taverne', 'Île flottante', 'Synthwave', 'Chambre'])
    await click(button(root, 'Voir les 22 vidéos'))
    expect(root.querySelectorAll('.tp-video')).toHaveLength(22)
    expect([...media, ...written]).toEqual([])
  })

  it('has « Toujours lire » off and « Cadrage » on Centre for a video that was just chosen', () => {
    background = builtinBackground('lucium-aurores-boreales.mp4')
    const { root } = section()
    expect(root.querySelector<HTMLInputElement>('[role="switch"]')!.checked).toBe(false)
    expect(pressed(root, 'Cadrage')).toEqual(['Centre'])
    expect(root.textContent).toContain('Vidéo · Aurores')
    expect(root.textContent).toContain('Il ne se règle pas ici.')
  })

  it('writes « Toujours lire », the framing and a colour, and removes the background with « Aucun »', async () => {
    background = builtinBackground('lucium-village.mp4')
    const { root, media, written, framed } = section()
    await click(root.querySelector('[role="switch"]')!)
    expect(written.at(-1)).toMatchObject({ playUnfocused: true, paused: false })
    await click(button(root, 'Haut'))
    expect(framed).toEqual([[50, 0]])
    await click(button(root, 'Couleur'))
    expect(written.at(-1)).toEqual({ type: 'color', value: '#5b6ce0' })
    await click(button(root, 'Aucun'))
    expect(media).toEqual([null])
  })

  it('keeps Pause, the speed and the frame', async () => {
    background = builtinBackground('lucium-village.mp4')
    const { root, written } = section()
    await click(button(root, t('space-customize.fond-video-pause')))
    expect(written.at(-1)).toMatchObject({ paused: true })
    expect(root.querySelector('input[type="range"]')).not.toBeNull()
    expect(root.querySelector('.tp-more summary')!.textContent).toBe('Régler le cadre')
  })
})

describe('the theme panel', () => {
  const open = () => {
    mounted = mount(createElement(ThemeEditor, { spaceId: state.spaces[0]!.id }))
    return mounted.container
  }

  const panel = (root: Element, name: string) => root.querySelector<HTMLElement>(`[role="tabpanel"][aria-label="${name}"]`)!
  const tab = (root: Element, name: string) => [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((each) => each.textContent === name)!

  it('has three tabs, opens on « Thème » with eight cards, and ends on « Appliquer à tous les espaces », « Annuler » and « Terminé »', async () => {
    const root = open()
    expect(root.querySelector('h2')!.textContent!.replace(/\s/g, ' ')).toBe('Thème de l’espace « Atelier »')
    expect([...root.querySelectorAll('[role="tab"]')].map((each) => each.textContent)).toEqual(['Thème', 'Couleur', 'Arrière-plan'])
    expect(root.querySelectorAll('.tp-theme')).toHaveLength(8)
    expect([panel(root, 'Thème').hidden, panel(root, 'Couleur').hidden, panel(root, 'Arrière-plan').hidden]).toEqual([false, true, true])
    await click(tab(root, 'Couleur'))
    expect([panel(root, 'Thème').hidden, panel(root, 'Couleur').hidden]).toEqual([true, false])
    expect(panel(root, 'Couleur').querySelector('.tp-swatch')).not.toBeNull()
    expect(panel(root, 'Arrière-plan').textContent).toContain('Fond de la barre latérale')
    expect(root.querySelector('.tp-foot label')!.textContent).toBe('Appliquer à tous les espaces')
    expect([...root.querySelectorAll('.tp-foot button')].map((each) => each.textContent)).toEqual(['Annuler', 'Terminé'])
  })

  it('opens every theme from « Les 20 thèmes »', async () => {
    const root = open()
    await click(root.querySelector('.tp-ready')!)
    expect(root.querySelectorAll('.tp-theme').length).toBeGreaterThanOrEqual(20)
  })

  it('moves between the tabs with the arrows', async () => {
    const root = open()
    await act(async () => void tab(root, 'Thème').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })))
    expect(tab(root, 'Arrière-plan').getAttribute('aria-selected')).toBe('true')
  })

  const everySpace = () => sent.filter((each) => (each as { kind?: string }).kind === 'apply-all')

  it('gives the theme to every space on « Terminé » only, and only when the box is ticked', async () => {
    second = true
    const root = open()
    await click(root.querySelector('.tp-foot input')!)
    expect(everySpace()).toEqual([])
    await click(button(root, 'Terminé'))
    await settle()
    expect(everySpace()).toHaveLength(1)
    expect(sent).toContain('close')
  })

  it('leaves the other spaces alone on « Annuler »', async () => {
    second = true
    const root = open()
    await click(root.querySelector('.tp-foot input')!)
    await click(button(root, 'Annuler'))
    await settle()
    expect(everySpace()).toEqual([])
  })

  it('keeps « Réinitialiser », « Couleur du site » and « Importer un style… » in the « ⋯ » menu', async () => {
    const root = open()
    const more = () => root.querySelector<HTMLButtonElement>('[aria-label="Autres actions sur le thème"]')!
    await click(more())
    const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    expect(items().map((each) => each.textContent)).toEqual(['Réinitialiser', 'Couleur du site', 'Importer un style…'])
    await click(items()[1]!)
    await settle()
    await act(async () => new Promise((done) => requestAnimationFrame(() => done(undefined))))
    expect(JSON.stringify(sent)).toContain('#336699')
    await click(more())
    await click(items()[2]!)
    await settle()
    expect(sent).toContainEqual({ kind: 'import-style' })
  })

  it('goes back and closes on « Annuler »', async () => {
    const root = open()
    await click(button(root, 'Annuler'))
    expect(sent).toContain('close')
  })
})
