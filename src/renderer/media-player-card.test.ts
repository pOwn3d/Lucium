// @vitest-environment happy-dom
// The card of a tab that plays (planche A02): where the media is, −10 s and +10 s, its picture, and the paused players folded behind a line.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t, tp } from '@shared/i18n'
import type { SidebarState, TabItem, TabRuntime } from '@shared/model'
import { button, click, mount, type Mounted } from './dom.test-support'

const sent = vi.hoisted(() => [] as unknown[])
vi.mock('./api', () => ({ api: () => ({ media: (request: unknown) => sent.push(request) }), useSnapshot: () => null }))

import { MediaPlayers } from './MediaPlayer'

const tab = (id: string): TabItem => ({ id, spaceId: 's', url: `https://${id}.exemple/`, title: id, pinned: false, createdAt: 1, lastActiveAt: 2 })
const base: TabRuntime = { loading: false, audible: true, muted: false, awake: true, media: true, playing: true }
const state = { tabs: ['old', 'muted', 'front'].map(tab), spaces: [{ id: 's', name: 'Travail' }] } as unknown as SidebarState

let mounted: Mounted | null = null
const draw = async (media: string[], tabs: Record<string, Partial<TabRuntime>>) => {
  mounted = mount(createElement(MediaPlayers, { state, runtime: { media, tabs: Object.fromEntries(media.map((id) => [id, { ...base, ...tabs[id] }])) } as never }))
}
const cards = () => [...mounted!.container.querySelectorAll('[data-media-player]')].map((card) => card.getAttribute('data-media-player'))

beforeEach(() => {
  setLanguage('fr')
  sent.length = 0
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the card of a tab that plays', () => {
  it('says where the media is, moves in it by 10 s, and shows the site, the space and the picture of the video', async () => {
    await draw(['front'], { front: { position: 252, positionAt: Date.now(), duration: 592, playing: false, picture: 'data:image/jpeg;base64,AAAA' } })
    const card = mounted!.container
    expect(card.querySelector('.mp-progress')?.getAttribute('aria-valuetext')).toBe('4:12 / 9:52')
    expect(card.querySelector('.mp-progress')?.textContent).toBe('4:12−5:40')
    expect(card.querySelector('.mp-origin')?.textContent).toBe('front.exemple · Travail')
    expect(card.querySelector('img.mp-picture')?.getAttribute('src')).toBe('data:image/jpeg;base64,AAAA')
    for (const [name, label] of [['.mp-rewind', t('media-player.reculer-de-10-s')], ['.mp-forward', t('media-player.avancer-de-10-s')]] as const) {
      expect(card.querySelector(name)?.getAttribute('aria-label')).toBe(label)
      await click(card.querySelector(name)!)
    }
    expect(sent).toEqual([{ tabId: 'front', command: 'rewind' }, { tabId: 'front', command: 'forward' }])
  })

  it('has no time and moves nowhere for a live stream or a protected media', async () => {
    for (const info of [{}, { position: 1, duration: 9, protected: true }]) {
      await draw(['front'], { front: info })
      const forward = mounted!.container.querySelector('.mp-forward') as HTMLElement
      expect(forward.getAttribute('aria-disabled')).toBe('true')
      await click(forward)
      expect(sent).toEqual([])
      expect(mounted!.container.querySelector('.mp-progress') === null).toBe(!('duration' in info))
      mounted!.unmount()
      mounted = null
    }
  })

  it('folds the other paused players behind a line that shows them', async () => {
    await draw(['old', 'muted', 'front'], { old: { playing: false, audible: false }, muted: { playing: false, audible: false } })
    expect(cards()).toEqual(['front'])
    await click(button(mounted!.container, tp('media-player.autres-en-pause', 2)))
    expect(cards()).toEqual(['old', 'muted', 'front'])
  })
})
