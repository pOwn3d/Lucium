// @vitest-environment happy-dom
// The layer of the panels, mounted in a document and told what the main process tells it: a panel to show, then that it is closed. What is
// checked is what only a mounted tree shows: a closed panel is unmounted (what it was waiting to do is done at once, nothing of it stays in the
// document), the late closing of the site popover does not close the panel that took its place, a panel that fails to draw closes the layer, a
// panel that is writing keeps the layer, and the popovers at the side keep a focus like the other panels.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SITE_POPOVER_MOTION } from '@shared/command-bar'
import { t } from '@shared/i18n'
import type { LuciumApi, OverlayRequest, UiSnapshot } from '@shared/ipc'
import { NEUTRAL_TINT } from '@shared/model'
import type { Note } from '@shared/notes'
import { createInitialState } from '@shared/sidebar'
import { OverlayHost, PanelBoundary } from './OverlayHost'
import { holdOverlay } from './overlay-hold'
import { button, click, installBridge, mount, settle, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
let show: (request: OverlayRequest | null) => void = () => undefined
let closeOverlay: ReturnType<typeof vi.fn<() => void>>

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

/** The bridge to the main process: `own` is what the test answers, and the layer's own subscription hands the test the way to show a panel. */
function bridge(own: Partial<LuciumApi> = {}): void {
  closeOverlay = vi.fn<() => void>()
  installBridge({
    closeOverlay,
    onShowOverlay: (listener: (request: OverlayRequest | null) => void) => {
      show = listener
      return () => undefined
    },
    ...own
  })
}

function host(own: Partial<LuciumApi> = {}): HTMLElement {
  bridge(own)
  mounted = mount(createElement(OverlayHost))
  return mounted.container
}

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

describe('a panel the main process closed', () => {
  const PAGE = 'https://a.example/'

  it('is unmounted at once: a page that was waiting to be forgotten is forgotten, and nothing of the panel stays in the document', async () => {
    const snapshot = { state: createInitialState({ now: 0, newId: () => 'x' }) } as unknown as UiSnapshot
    const forgetHistory = vi.fn(async (_url: string, _profileId?: string) => undefined)
    const container = host({
      getSnapshot: async () => snapshot,
      searchHistory: async () => [{ url: PAGE, title: 'A', visitCount: 1, lastVisitAt: Date.now() }],
      forgetHistory
    })
    await settle(() => show({ panel: 'history' }))
    // The panel asks for its pages a moment after it opens.
    await settle(() => wait(200))
    await click(button(container, t('manage-panels.oublier')))
    // The eight seconds to take it back have only started.
    expect(forgetHistory).not.toHaveBeenCalled()
    expect(container.querySelector('[role="dialog"]')).not.toBeNull()

    await settle(() => show(null))
    expect(forgetHistory).toHaveBeenCalledTimes(1)
    expect(forgetHistory.mock.calls[0]![0]).toBe(PAGE)
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(container.innerHTML).toBe('')
  })
})

describe('« Vues de travail… » of the « + »', () => {
  it('mounts the list of the work views', async () => {
    const snapshot = { state: createInitialState({ now: 0, newId: () => 'x' }) } as unknown as UiSnapshot
    const container = host({ getSnapshot: async () => snapshot })
    await settle(() => show({ panel: 'workviews' }))
    expect(container.querySelector('.work-view-sheet')).not.toBeNull()
  })
})

describe('the print sheet', () => {
  it('is drawn by the layer', async () => {
    const container = host({ printPreview: async () => ({ ok: false as const }), printPlace: () => {}, printAct: () => {} })
    await settle(() => show({ panel: 'print', request: { id: 'print-1', printers: [], backgrounds: true, margins: 'normal', mac: true } }))
    expect(container.querySelector('.print-sheet')).not.toBeNull()
  })
})

describe('the site popover, which folds back before it closes', () => {
  const escape = (): Promise<void> => settle(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))

  it('closes the layer once its fold is over', async () => {
    host()
    await settle(() => show({ panel: 'site' }))
    await escape()
    expect(closeOverlay).not.toHaveBeenCalled()
    await settle(() => wait(SITE_POPOVER_MOTION.closeMs + 80))
    expect(closeOverlay).toHaveBeenCalledTimes(1)
  })

  it('does not close the panel that opened while it was folding', async () => {
    host()
    await settle(() => show({ panel: 'site' }))
    await escape()
    await settle(() => show({ panel: 'windowname' }))
    await settle(() => wait(SITE_POPOVER_MOTION.closeMs + 80))
    expect(closeOverlay).not.toHaveBeenCalled()
  })
})

describe('a panel that fails to draw', () => {
  it('is logged with its name, and the layer is closed (an empty layer has no way out, and the question it carried would wait for good)', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    bridge()
    const Broken = (): never => {
      throw new Error('cannot draw')
    }
    mounted = mount(createElement(PanelBoundary, { panel: 'permission', children: createElement(Broken) }))
    expect(logged).toHaveBeenCalledWith('[overlay] the permission panel failed to draw:', 'cannot draw')
    expect(closeOverlay).toHaveBeenCalledTimes(1)
    expect(mounted.container.innerHTML).toBe('')
  })
})

describe('a panel that is writing something that cannot be stopped', () => {
  it('keeps the layer: neither a click outside nor Escape closes it, until the panel lets go', async () => {
    const container = host()
    await settle(() => show({ panel: 'import' }))
    const backdrop = container.querySelector('.backdrop')!
    const clickOutside = (): void => act(() => void backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    const pressEscape = (): void => act(() => void backdrop.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))

    const release = holdOverlay()
    clickOutside()
    pressEscape()
    expect(closeOverlay).not.toHaveBeenCalled()

    release()
    clickOutside()
    expect(closeOverlay).toHaveBeenCalledTimes(1)
    pressEscape()
    expect(closeOverlay).toHaveBeenCalledTimes(2)
  })
})

describe('the popovers at the side (the site, the downloads)', () => {
  it('take the focus again when what had it goes away, like the other panels', async () => {
    const container = host()
    await settle(() => show({ panel: 'downloads' }))
    const backdrop = container.querySelector('.backdrop')!
    const panel = backdrop.querySelector<HTMLElement>('[role="dialog"]')!
    expect(panel).not.toBeNull()
    act(() => (document.activeElement as HTMLElement | null)?.blur())
    expect(backdrop.contains(document.activeElement)).toBe(false)
    // Something changes in the panel while nothing has the focus (a row removed takes the focus with it).
    await settle(async () => {
      backdrop.append(document.createElement('span'))
      await wait(20)
    })
    expect(backdrop.contains(document.activeElement)).toBe(true)
  })

  it('are drawn in their place from the first frame, with the state the layer was sent just before the request', async () => {
    // A window whose sidebar is at the right: the downloads popover hangs inside the sidebar, 8 px from its left edge, not at the window's left.
    const initial = createInitialState({ now: 0, newId: ((n = 0) => () => `id${++n}`)() })
    const state = { ...initial, settings: { ...initial.settings, sidebarRight: true, sidebarVisible: true, sidebarWidth: 323 } }
    const listeners = new Set<(snapshot: UiSnapshot) => void>()
    const container = host({
      // The panel's own read of the state comes back late when the main process is busy: here it never does.
      getSnapshot: () => new Promise<UiSnapshot>(() => undefined),
      onSnapshot: (listener: (snapshot: UiSnapshot) => void) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      }
    })
    // What the main process does when a panel opens on a closed layer (browser-overlay.ts): the state the layer missed, then the request.
    act(() => listeners.forEach((listener) => listener({ state, runtime: { tabs: {} }, downloads: [] } as unknown as UiSnapshot)))
    await settle(() => show({ panel: 'downloads' }))
    const backdrop = container.querySelector<HTMLElement>('.backdrop.popover-left')!
    expect(backdrop.style.getPropertyValue('--sb-left')).toBe(`${window.innerWidth - 323}px`)
    // The card of the downloads opens towards the page, its right end past the button (downloads-popover.ts).
    expect(backdrop.classList.contains('popover-end')).toBe(true)
    expect(backdrop.style.getPropertyValue('--dl-right')).toBe(`${323 - 167}px`)
    expect(backdrop.style.getPropertyValue('--dl-width')).toBe('400px')
  })
})

describe('the downloads popover with the sidebar at the left', () => {
  it('keeps the place the stylesheet gives it: none of the variables of the right side', async () => {
    const snapshot = { state: createInitialState({ now: 0, newId: ((n = 0) => () => `id${++n}`)() }), runtime: { tabs: {} }, downloads: [] } as unknown as UiSnapshot
    const listeners = new Set<(value: UiSnapshot) => void>()
    const container = host({
      getSnapshot: async () => snapshot,
      onSnapshot: (listener: (value: UiSnapshot) => void) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      }
    })
    act(() => listeners.forEach((listener) => listener(snapshot)))
    await settle(() => show({ panel: 'downloads' }))
    const backdrop = container.querySelector<HTMLElement>('.backdrop.popover-left')!
    expect(backdrop.classList.contains('popover-end')).toBe(false)
    expect(backdrop.style.getPropertyValue('--dl-right')).toBe('')
    expect(backdrop.style.getPropertyValue('--dl-width')).toBe('')
  })
})

describe('the notes panel, asked with or without a scope', () => {
  const PAGE = 'https://a.example/'
  const notes: Note[] = [
    { id: 'p', text: 'Sur la page', createdAt: 1, updatedAt: 3, link: { kind: 'page', url: PAGE } },
    { id: 'o', text: 'Autre page', createdAt: 1, updatedAt: 1, link: { kind: 'page', url: 'https://b.example/' } }
  ]
  const checked = (container: HTMLElement): string | undefined => container.querySelector('[role="radio"][aria-checked="true"]')?.textContent ?? undefined

  /** The layer, the page on screen having a note of its own. */
  function onPage(): HTMLElement {
    const initial = createInitialState({ now: 0, newId: () => 'sp' })
    const tab = { id: 't1', spaceId: 'sp', url: PAGE, title: 'A', pinned: false, createdAt: 1, lastActiveAt: 1 }
    const snapshot = { state: { ...initial, tabs: [tab], activeTabBySpace: { sp: 't1' } }, runtime: { tabs: {} }, extensions: [], downloads: [], platform: 'darwin' } as unknown as UiSnapshot
    return host({ getSnapshot: async () => snapshot, notes: async () => ({ ok: true, notes }) })
  }

  it('opens on « Cette page » for the request of Page › Outils › Notes, and on « Toutes » for the toolbar’s « Toutes les notes » (the scope reaches the panel)', async () => {
    const container = onPage()
    await settle(() => show({ panel: 'notes' }))
    expect(checked(container)).toBe(t('notes.cette-page'))
    await settle(() => show({ panel: 'notes', scope: 'all' }))
    expect(checked(container)).toBe(t('notes.toutes'))
  })
})

describe('« Découvrir Lucium » in the layer', () => {
  const snapshot = { state: createInitialState({ now: 0, newId: () => 'x' }), runtime: { tabs: {} }, extensions: [], downloads: [], platform: 'darwin' } as unknown as UiSnapshot

  it('is drawn for the request { panel: "discover" }, as a modal panel: a press on the backdrop around it closes the layer', async () => {
    const container = host({ getSnapshot: async () => snapshot })
    await settle(() => show({ panel: 'discover' }))
    expect(container.querySelector('[role="dialog"] h2')?.textContent).toBe(t('discover.titre'))
    const backdrop = container.querySelector<HTMLElement>('.backdrop')!
    expect(backdrop).not.toBeNull()
    expect(backdrop.contains(container.querySelector('[role="dialog"]'))).toBe(true)
    await settle(() => void backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    expect(closeOverlay).toHaveBeenCalledTimes(1)
  })
})

describe('what the request says of a panel (boards B02)', () => {
  it('keeps the library button off the sheet of a private capture', async () => {
    const container = host()
    const label = t('annotate-sheet.ouvrir-dans-la-bibliotheque')
    const has = (): boolean => [...container.ownerDocument.querySelectorAll('button')].some((one) => one.textContent === label)
    await settle(() => show({ panel: 'annotate', id: 'a', width: 10, height: 10 }))
    expect(has()).toBe(true)
    await settle(() => show({ panel: 'annotate', id: 'b', width: 10, height: 10, private: true }))
    expect(has()).toBe(false)
  })

  it('opens the library on the captures when asked for them', async () => {
    const snapshot = { state: createInitialState({ now: 0, newId: () => 'sp' }), runtime: { tabs: {} }, downloads: [], platform: 'darwin' } as unknown as UiSnapshot
    const listeners = new Set<(value: UiSnapshot) => void>()
    const container = host({
      getSnapshot: async () => snapshot,
      onSnapshot: (listener: (value: UiSnapshot) => void) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      }
    })
    act(() => listeners.forEach((listener) => listener(snapshot)))
    await settle(() => show({ panel: 'filelibrary', kind: 'capture' }))
    await settle(() => wait(20))
    expect(container.ownerDocument.querySelector('.filelibrary [role="radio"][aria-checked="true"]')?.textContent).toBe(t('file-library.captures'))
  })
})

describe('Escape in the Tweak editor', () => {
  const snapshot = { state: createInitialState({ now: 0, newId: () => 'x' }) } as unknown as UiSnapshot

  async function editor(): Promise<HTMLElement> {
    const container = host({ getSnapshot: async () => snapshot, dispatch: vi.fn(async () => undefined) })
    await settle(() => show({ panel: 'boost', host: 'exemple.fr' }))
    expect(container.querySelector('.bx[role="dialog"]')).not.toBeNull()
    return container
  }

  /** The key goes where the keyboard is: to the body when nothing has the focus. */
  async function escape(): Promise<void> {
    await settle(() => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
  }

  it('closes it with the focus it takes on opening', async () => {
    await editor()
    await escape()
    expect(closeOverlay).toHaveBeenCalledTimes(1)
  })

  it('closes it when nothing has the focus any more', async () => {
    await editor()
    await settle(() => (document.activeElement as HTMLElement).blur())
    expect(document.activeElement).toBe(document.body)
    await escape()
    expect(closeOverlay).toHaveBeenCalledTimes(1)
  })

  it('leaves the Code view first, and closes at the next press', async () => {
    const container = await editor()
    await click(button(container, t('boost-editor.code')))
    await settle(() => (document.activeElement as HTMLElement | null)?.blur())
    await escape()
    expect(closeOverlay).not.toHaveBeenCalled()
    expect(container.querySelector('.bx-text')).toBeNull()
    await escape()
    expect(closeOverlay).toHaveBeenCalledTimes(1)
  })

  /** The editor on a Tweak that is saved: its title menu can delete it. */
  async function savedEditor(): Promise<HTMLElement> {
    const state = createInitialState({ now: 0, newId: () => 'x' })
    const saved = { id: 'a', name: 'Lecture', host: 'exemple.fr', enabled: true, css: '', js: '', zoom: 1, zap: [], tint: NEUTRAL_TINT }
    const container = host({ getSnapshot: async () => ({ state: { ...state, boosts: [saved] } }) as unknown as UiSnapshot, dispatch: vi.fn(async () => undefined) })
    await settle(() => show({ panel: 'boost', host: 'exemple.fr', id: 'a' }))
    await click(container.querySelector('.bx-title')!)
    return container
  }

  it('gives up a deletion it was asking about, not the editor, when nothing has the focus', async () => {
    const container = await savedEditor()
    await click(button(container, t('site-panel.supprimer-cette-retouche')))
    expect(container.textContent).toContain(t('boost-editor.cette-action-est-irreversible'))
    await settle(() => (document.activeElement as HTMLElement | null)?.blur())
    await escape()
    expect(container.textContent).not.toContain(t('boost-editor.cette-action-est-irreversible'))
    expect(closeOverlay).not.toHaveBeenCalled()
  })

  it('leaves the field of the name without closing', async () => {
    const container = await savedEditor()
    await click(button(container, t('boost-editor.renommer-cette-retouche')))
    ;(container.querySelector('.bx-rename') as HTMLInputElement).focus()
    await escape()
    expect(container.querySelector('.bx-rename')).toBeNull()
    expect(closeOverlay).not.toHaveBeenCalled()
  })
})
