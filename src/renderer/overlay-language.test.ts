// @vitest-environment happy-dom
// The layer of panels is a page apart, and a page reads French until something sets its language. Only the panels that draw the state did, so with
// the interface in English the sheet of the news (and the other panels that are given all they show) stayed in French until another panel had been
// opened. The layer itself follows the language, whatever panel it is asked for.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CATALOGUES, setLanguage } from '@shared/i18n'
import type { OverlayRequest, UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { OverlayHost } from './OverlayHost'
import { installBridge, mount, settle, type Mounted } from './dom.test-support'

const state = createInitialState({ now: 1, newId: () => 'id' })
const snapshotIn = (language: 'fr' | 'en') =>
  ({ state: { ...state, settings: { ...state.settings, interfaceTranslated: true, language } }, platform: 'darwin' }) as unknown as UiSnapshot

const NEWS: OverlayRequest = { panel: 'whatsnew', sheet: { version: '1.2.3', date: '', intro: '', fromUpdate: true, sections: [{ kind: 'added', name: 'Added', points: [{ title: 'One', text: 'two' }] }] } }

let mounted: Mounted | null = null
let show: (request: OverlayRequest | null) => void
let push: (snapshot: UiSnapshot) => void

/** The layer as it loads: `first` is what the main process answers to its read of the state, and nothing has set the language yet. */
function layer(first: UiSnapshot | null): HTMLElement {
  installBridge({
    getSnapshot: () => Promise.resolve(first),
    onSnapshot: (listener: (snapshot: UiSnapshot) => void) => {
      push = listener
      return () => undefined
    },
    onShowOverlay: (listener: (request: OverlayRequest | null) => void) => {
      show = listener
      return () => undefined
    }
  })
  mounted = mount(createElement(OverlayHost))
  return mounted.container
}

const heading = (container: Element): string => container.querySelector('h2')?.textContent ?? ''
const buttons = (container: Element): string[] => [...container.querySelectorAll('button')].map((one) => one.textContent?.trim() ?? '')

beforeEach(() => {
  setLanguage('fr')
  document.documentElement.lang = 'fr'
})
afterEach(async () => {
  mounted?.unmount()
  mounted = null
  // The document lets go of the snapshot a moment after its last view (api.ts).
  await settle()
  setLanguage('fr')
  vi.restoreAllMocks()
})

describe('the language of the layer of panels', () => {
  it('draws the sheet of the news in the language of the state sent just before it, from its first opening', async () => {
    const container = layer(null)
    await settle()
    // The order of the main process: the state the closed layer missed, then the panel.
    act(() => {
      push(snapshotIn('en'))
      show(NEWS)
    })
    expect(heading(container)).toBe('What’s new in Lucium 1.2.3')
    expect(container.querySelector('#news-lead')?.textContent).toMatch(/^Update installed\./)
    expect(buttons(container)).not.toContain('Fermer')
    expect(buttons(container)).toContain('Close')
    expect(document.documentElement.lang).toBe('en')
  })

  it('reads the state itself when none was sent to it', async () => {
    const container = layer(snapshotIn('en'))
    await settle()
    act(() => show(NEWS))
    expect(heading(container)).toBe('What’s new in Lucium 1.2.3')
  })

  it('draws the open sheet again when the language changes', async () => {
    const container = layer(snapshotIn('en'))
    await settle()
    act(() => show(NEWS))
    expect(heading(container)).toBe('What’s new in Lucium 1.2.3')
    act(() => push(snapshotIn('fr')))
    expect(heading(container)).toContain('Nouveautés')
    expect(document.documentElement.lang).toBe('fr')
  })

  it('does the same for another panel that reads no state of its own', async () => {
    const container = layer(snapshotIn('en'))
    await settle()
    act(() => show({ panel: 'leave', request: { id: 'q1', site: 'a.example' } } as unknown as OverlayRequest))
    expect(buttons(container).sort()).toEqual(['Leave page', 'Stay on page'])
    expect(container.querySelector('.lu-dialog-text')?.textContent).toMatch(/^The site a\.example warns that/)
  })

  // The catalogue of a language is loaded when its first state arrives (api.ts, publish): the state is shown once it is, and a panel asked for in
  // the meantime used to be drawn at once, in the language the layer had before. The sheet of sharing was seen in English one time out of five.
  describe.each([
    ['en', 'What do you want to share with meet.example?'],
    ['fr', 'Que partager avec meet.example\u202f?']
  ] as const)('a panel asked for while the catalogue of its language is still loading (%s)', (language, title) => {
    const SHARE = { panel: 'share', request: { id: 's1', site: 'meet.example', choices: [], initialId: null, lastId: null, audioKinds: [] } } as unknown as OverlayRequest

    it('is never drawn in another language, from its first frame', async () => {
      const catalogues = CATALOGUES as Record<string, unknown>
      const kept = catalogues[language]
      // The layer reads the other language until the one asked for is in.
      setLanguage(language === 'en' ? 'fr' : 'en')
      for (let round = 0; round < 50; round += 1) {
        delete catalogues[language]
        const container = layer(null)
        await settle()
        const seen: string[] = []
        const watch = new MutationObserver(() => seen.push(heading(container)))
        watch.observe(container, { childList: true, subtree: true, characterData: true })
        act(() => {
          push(snapshotIn(language))
          show(SHARE)
        })
        await settle()
        watch.disconnect()
        expect(heading(container)).toBe(title)
        expect(seen.filter((one) => one !== '' && one !== title)).toEqual([])
        mounted?.unmount()
        mounted = null
        await settle()
        catalogues[language] = kept
      }
    })
  })
})
