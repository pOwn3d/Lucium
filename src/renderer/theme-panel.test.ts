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
const snapshot = () => ({ state: { ...state, spaces: [{ ...state.spaces[0]!, name: 'Atelier', background }] }, platform: 'darwin', themePreview: null })
const bridge = {
  dispatch: async (action: unknown) => void sent.push(action),
  themeCode: async () => ({ ok: true, message: '' }),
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

  it('goes from the colour to the background, then the ready themes, and ends on « Annuler » and « Terminé »', () => {
    const root = open()
    expect(root.querySelector('h2')!.textContent!.replace(/\s/g, ' ')).toBe('Thème de l’espace « Atelier »')
    const labels = [...root.querySelectorAll('.tp-label')].map((each) => each.firstChild!.textContent!.trim())
    expect(labels.slice(0, 3)).toEqual(['Couleur', 'Fond de la barre latérale', 'Thèmes prêts'])
    expect([...root.querySelectorAll('.tp-foot button')].map((each) => each.textContent)).toEqual(['Appliquer à tous les espaces', 'Annuler', 'Terminé'])
    expect(root.querySelector('.tp-list')).toBeNull()
  })

  it('keeps « Réinitialiser » and « Couleur du site » in the « ⋯ » menu', async () => {
    const root = open()
    const more = () => root.querySelector<HTMLButtonElement>('[aria-label="Autres actions sur le thème"]')!
    await click(more())
    const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    expect(items().map((each) => each.textContent)).toEqual(['Réinitialiser', 'Couleur du site'])
    await click(items()[1]!)
    await settle()
    await act(async () => new Promise((done) => requestAnimationFrame(() => done(undefined))))
    expect(JSON.stringify(sent)).toContain('#336699')
  })

  it('goes back and closes on « Annuler »', async () => {
    const root = open()
    await click(button(root, 'Annuler'))
    expect(sent).toContain('close')
  })
})
