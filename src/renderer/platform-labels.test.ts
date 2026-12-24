// What the interface offers on the system it runs on: the button that shows a downloaded file names the file manager of the system, and
// "Share" is offered only where the system has a share menu (macOS). Rendered with the real components (no window).
import { readdirSync, readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { DownloadInfo } from '@shared/model'
import { PLATFORM_FACTS, bubbleRevealLabel, revealLabel, type PlatformId } from '@shared/platform'
import { siteActions } from '@shared/site-actions'
import { createInitialState, reduce } from '@shared/sidebar'
import { bubbleView } from '@shared/download-status'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))

import { DownloadBubble } from './DownloadStatus'
import { noteMenuItems } from './NotesPanel'
import { DownloadsPanel } from './Panels'
import { SitePanel } from './SitePanel'

const FILE: DownloadInfo = { id: 'd1', filename: 'a.pdf', url: 'https://exemple.fr/a.pdf', path: '/tmp/a.pdf', state: 'completed', receivedBytes: 10, totalBytes: 10, startedAt: 1 }
const noop = (): void => undefined

function on(platform: PlatformId): void {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }), addEventListener: noop, removeEventListener: noop })
  setLanguage('fr')
  const ctx = { now: 1, newId: ((n) => () => `id${++n}`)(0) }
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://exemple.fr/a', spaceId: state.spaces[0]!.id }, ctx)
  holder.snapshot = { platform, state, downloads: [FILE], extensions: [], runtime: { tabs: {} }, private: false }
}

afterEach(() => vi.unstubAllGlobals())

const reveal = (platform: PlatformId): string => revealLabel(platform)
const shareTile = (): boolean => renderToStaticMarkup(createElement(SitePanel)).includes(`class="scc-tile" aria-label="${t('toolbar.partager')}"`)

describe.each(['darwin', 'win32', 'linux'] as const)('the interface on %s', (platform) => {
  it('names the file manager of the system in the bubble and in the list of the downloads', () => {
    on(platform)
    const view = bubbleView({ kind: 'done', id: 'd1', until: 6000 }, FILE)
    const bubble = renderToStaticMarkup(createElement(DownloadBubble, { view, canResume: false, onOpen: noop, onReveal: noop, onResume: noop, onClose: noop, onHold: noop, onRelease: noop }))
    expect(bubble).toContain(`>${reveal(platform)}</button>`)
    expect(renderToStaticMarkup(createElement(DownloadsPanel))).toContain(`aria-label="${reveal(platform)}"`)
  })

  it('offers "Share" in the page actions and in the menu of a note only with a share menu', () => {
    on(platform)
    const mac = platform === 'darwin'
    // The shield panel draws its action tiles again (card 1793): « Partager » is a tile there, in the list of the page actions and in the menu of
    // a note only where the system has a share menu.
    expect(shareTile()).toBe(mac)
    const state = (holder.snapshot as { state: ReturnType<typeof createInitialState> }).state
    const offered = siteActions({ url: 'https://exemple.fr/a', host: 'exemple.fr', privateTab: false, privateWindow: false, settings: state.settings, shareSheet: PLATFORM_FACTS[platform].shareSheet, imageText: PLATFORM_FACTS[platform].imageText, annotateEnabled: false })
    expect(offered.includes('share')).toBe(mac)
    expect(noteMenuItems('x', false, mac).some((item) => item.id === 'share')).toBe(mac)
  })
})

describe('the action bubble of a mini window, a 380 px card on one line', () => {
  // Measured in a headless browser with the real sheets: the full Windows label pushed the close cross out of the card.
  it.each([
    ['fr', 'darwin', 'Afficher dans le Finder'],
    ['en', 'darwin', 'Show in Finder'],
    ['fr', 'win32', 'Dans l’Explorateur'],
    ['en', 'win32', 'In Explorer'],
    ['fr', 'linux', 'Dans le dossier'],
    ['en', 'linux', 'In Folder']
  ] as const)('writes a label that fits (%s, %s)', (language, platform, label) => {
    setLanguage(language)
    expect(bubbleRevealLabel(platform)).toBe(label)
  })

  it('draws that label on its button, with the full one as its tooltip', () => {
    const source = readFileSync(new URL('littlearc.tsx', import.meta.url), 'utf8')
    expect(source).toMatch(/<button className="lt-bubble-btn" title=\{revealLabel\(platform\)\}[^\n]*\n\s*\{bubbleRevealLabel\(platform\)\}/)
  })
})

describe('the views that cannot be rendered here (the pages of the mini window)', () => {
  it('write no label of the Finder of their own: every reveal button goes through revealLabel', () => {
    const dir = new URL('.', import.meta.url)
    const written = readdirSync(dir)
      .filter((name) => name.endsWith('.tsx'))
      .filter((name) => /t\('(panels\.afficher-dans-le-finder|littlearc\.dans-le-finder)'\)/.test(readFileSync(new URL(name, dir), 'utf8')))
    expect(written).toEqual([])
  })
})
