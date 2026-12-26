// @vitest-environment happy-dom
// What the review of the planches C found: the keyboard in the sheets that have a « ⋯ », the focus, what a row lets be read, what the redesign must
// not lose (« Remplir » only on the exact address, a deletion asked twice), « Lire » in reader mode and « Essayer » on a dead tab.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ImportReport } from '@shared/import-sources'
import type { Folder, SidebarState } from '@shared/model'
import type { LiveFolder } from '@shared/live-folders'
import { NO_PASSWORDS_VIEW, type PasswordReply, type PasswordRequest, type PasswordsView } from '@shared/passwords'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { DeadTabsSheet } from './DeadTabsSheet'
import { FileLibrary } from './FileLibrary'
import { ImportSheet } from './ImportSheet'
import { LiveItems } from './LiveRows'
import { PasswordsPanel } from './PasswordsPanel'
import { ReadLater } from './ReadLater'
import { Sidebar } from './Sidebar'
import { TidyPanel } from './TidyPanel'
import { focusNextIn, focusableIn } from './templates/useFocusScope'
import { RowMore } from './ui/RowMore'
import { Select } from './ui/Select'
import { button, click, installBridge, mount, settle, type, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => (window as unknown as { lucium: unknown }).lucium, useSnapshot: () => holder.snapshot }))

let mounted: Mounted | null = null
const draw = (element: Parameters<typeof mount>[0]): HTMLElement => (mounted = mount(element)).container
const key = (target: Element, name: string): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  act(() => void target.dispatchEvent(event))
  return event
}
const one = <E extends HTMLElement>(root: ParentNode, selector: string): E => {
  const found = root.querySelector<E>(selector)
  if (!found) throw new Error(`nothing matches ${selector}`)
  return found
}

let dispatched: Action[] = []
const bridge = (own: object = {}) => installBridge({ dispatch: async (action: Action) => void dispatched.push(action), closeOverlay: () => undefined, ...own })

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (state: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((s, a) => reduce(s, a, ctx), state)
const snapshotOf = (state: SidebarState, extra: object = {}) => ({ state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', ...extra })

beforeEach(() => {
  setLanguage('fr')
  dispatched = []
  holder.snapshot = null
  bridge()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const threeRows = () =>
  createElement('div', null, ...[1, 2, 3].map((i) => createElement(RowMore, { key: i, label: `Actions ${i}`, children: [createElement('button', { key: 'c', type: 'button', 'data-action': 'copy' }, `Copier ${i}`), createElement('button', { key: 'm', type: 'button', 'data-action': 'move-down' }, `Descendre ${i}`)] })))

describe('the keyboard in a sheet with « ⋯ » cards', () => {
  it('walks from one « ⋯ » to the next: the buttons of a closed card are not stops of Tab', () => {
    const container = draw(threeRows())
    expect(focusableIn(container).map((part) => part.getAttribute('aria-label'))).toEqual(['Actions 1', 'Actions 2', 'Actions 3'])
    const more = focusableIn(container)
    more[0]!.focus()
    expect(focusNextIn(container, document.activeElement, false)).toBe(more[1])
    expect(document.activeElement).toBe(more[1])
  })

  it('leaves the arrows to a drop-down inside the card: its list opens and the focus stays on it', async () => {
    const container = draw(createElement(RowMore, { label: 'Actions', children: [createElement(Select<string>, { key: 's', label: 'Dossier', value: '', onChange: () => undefined, options: [{ value: '', label: 'Aucun' }, { value: 'f', label: 'Films' }] }), createElement('button', { key: 'b', type: 'button' }, 'Supprimer')] }))
    await click(one(container, '[data-action="more"]'))
    const combo = one(container, '[role="combobox"]')
    combo.focus()
    key(combo, 'ArrowDown')
    expect(combo.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(combo)
  })

  it('gives the focus back to « ⋯ » after an action of the card, and keeps the card open for a move, which is repeated', async () => {
    const container = draw(threeRows())
    const more = one(container, '[aria-label="Actions 1"]')
    const card = one(container, '.lu-more-card')
    await click(more)
    const copy = button(card, 'Copier 1')
    copy.focus()
    await click(copy)
    expect([card.hidden, document.activeElement]).toEqual([true, more])
    await click(more)
    const down = button(card, 'Descendre 1')
    down.focus()
    await click(down)
    expect([card.hidden, document.activeElement]).toEqual([false, down])
  })

  it('closes a card that Tab leaves, and moves it with what scrolls', async () => {
    const container = draw(threeRows())
    const [first, second] = [...container.querySelectorAll<HTMLElement>('[data-action="more"]')]
    const card = one(container, '.lu-more-card')
    let top = 100
    first!.getBoundingClientRect = () => ({ top, bottom: top + 28, right: 500, left: 472, width: 28, height: 28, x: 472, y: top, toJSON: () => '' }) as DOMRect
    first!.focus()
    await click(first!)
    expect(card.style.top).toBe('132px')
    top = 60
    await settle(() => void container.dispatchEvent(new Event('scroll')))
    expect(card.style.top).toBe('92px')
    await settle(() => second!.focus())
    expect(card.hidden).toBe(true)
  })
})

const entry = (patch: Partial<PasswordsView['entries'][number]>) => ({ id: 'a'.repeat(32), origin: 'https://example.com', host: 'example.com', username: 'ana', totp: false, weak: false, reused: false, updatedAt: 1, ...patch })
const HERE = entry({})
const ELSEWHERE = entry({ id: 'b'.repeat(32), origin: 'https://other.example', host: 'other.example', username: 'bob' })

async function vaultPanel(first: PasswordsView) {
  let held = first
  const passwords = vi.fn(async (request: PasswordRequest): Promise<PasswordReply> => {
    if (request.kind === 'unlock') held = { ...held, vault: 'unlocked', entries: [HERE, ELSEWHERE] }
    return { ok: true, view: held } as PasswordReply
  })
  bridge({ passwords })
  const container = draw(createElement(PasswordsPanel))
  await settle()
  return { container, passwords }
}
const unlockedView: PasswordsView = { ...NO_PASSWORDS_VIEW, enabled: true, vault: 'unlocked', entries: [HERE, ELSEWHERE], page: { host: 'example.com', fillable: true, matching: [HERE.id] } } as PasswordsView

describe('the passwords', () => {
  it('put the focus in the filter once the vault is unlocked in the sheet', async () => {
    const { container } = await vaultPanel({ ...NO_PASSWORDS_VIEW, enabled: true, vault: 'locked' } as PasswordsView)
    type(one<HTMLInputElement>(container, '#pw-phrase'), 'a phrase that is long enough')
    await click(button(container, t('passwords-panel.deverrouiller')))
    await settle()
    expect(document.activeElement).toBe(one(container, 'input[type="search"]'))
  })

  it('offer « Remplir » on the row of the exact address only; elsewhere it is off, in the card', async () => {
    const { container, passwords } = await vaultPanel(unlockedView)
    const [here, elsewhere] = [...container.querySelectorAll<HTMLElement>('.passwords-row')]
    const fills = (row: Element) => [...row.querySelectorAll('button')].filter((b) => b.textContent === t('passwords-panel.remplir'))
    expect(fills(here!).map((b) => [b.disabled, b.closest('.lu-more-card') !== null])).toEqual([[false, false]])
    expect(fills(elsewhere!).map((b) => [b.disabled, b.closest('.lu-more-card') !== null])).toEqual([[true, true]])
    await click(fills(elsewhere!)[0]!)
    expect(passwords).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'fill' }))
  })

  it('delete an entry only once it is confirmed, with the focus on « Annuler » meanwhile', async () => {
    const { container, passwords } = await vaultPanel(unlockedView)
    const row = () => container.querySelector<HTMLElement>('.passwords-row')!
    await click(button(row(), t('passwords-panel.supprimer')))
    expect(passwords).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'remove' }))
    expect(document.activeElement).toBe(button(row(), t('passwords-panel.annuler')))
    await click(button(row(), t('passwords-panel.annuler')))
    expect(document.activeElement).toBe(one(container, 'input[type="search"]'))
    await click(button(row(), t('passwords-panel.supprimer')))
    await click(button(row(), t('passwords-panel.supprimer')))
    expect(passwords).toHaveBeenCalledWith({ kind: 'remove', id: HERE.id })
  })

  it('say whether « Nouveau » is open, and put the focus in the form it opens', async () => {
    const { container } = await vaultPanel(unlockedView)
    const create = button(container, t('passwords-panel.nouveau'))
    expect(create.getAttribute('aria-expanded')).toBe('false')
    await click(create)
    expect(create.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(one(container, `[aria-label="${t('passwords-panel.adresse-du-site')}"]`))
  })
})

const deadState = () => run(createInitialState(ctx), { type: 'tab/open', url: `https://gone.example/${'long/'.repeat(40)}`, background: true }, { type: 'tab/open', url: 'https://refused.example/', background: true })
const deadSheet = (extra: object = {}) => {
  const state = deadState()
  const ids = state.tabs.map((tab) => tab.id)
  holder.snapshot = snapshotOf(state, extra)
  const element = () => createElement(DeadTabsSheet, { entries: [{ id: ids[0]!, reason: 'not-found' as const }, { id: ids[1]!, reason: 'refused' as const }] })
  return { state, ids, element, container: draw(element()) }
}

describe('the dead tabs', () => {
  it('say why in a tag of its own, which a long address cannot push out of sight', () => {
    const { container } = deadSheet()
    expect(one(container, '.dt-why').textContent).toBe('Adresse introuvable')
    expect(container.querySelector('.dt-address .dt-why')).toBeNull()
  })

  it('show the tab of a row clicked on, and keep the sheet', async () => {
    const { container, ids } = deadSheet()
    await click(one(container, '.dt-show'))
    expect(dispatched).toEqual([{ type: 'tab/select', id: ids[0] }])
  })

  it('open with the focus on « Archiver », not on « Fermer »', () => {
    const { container } = deadSheet()
    expect(document.activeElement).toBe(one(container, '.lu-sheet-foot button[type="submit"]'))
  })

  it('try one again with « Réessayer », and all of them with « Tout réessayer »', async () => {
    const { container, ids } = deadSheet()
    await click(one(container, '[data-action="try"]'))
    await click(one(container, '[data-action="try-all"]'))
    expect(dispatched).toEqual([{ type: 'tabs/try-dead', ids: [ids[0]] }, { type: 'tabs/try-dead', ids }])
  })

  it('cannot try while a run goes on', async () => {
    const { container } = deadSheet({ reloadRun: { done: 0, total: 1, phase: 'awake' } })
    await click(one(container, '[data-action="try"]'))
    await click(one(container, '[data-action="try-all"]'))
    expect(dispatched).toEqual([])
  })

  it('leave out a tab that answers again, and go with the last one', () => {
    const closeOverlay = vi.fn()
    bridge({ closeOverlay })
    const { container, ids, state, element } = deadSheet()
    holder.snapshot = snapshotOf(state, { deadAnswered: [ids[0]] })
    mounted!.rerender(element())
    expect(container.querySelectorAll('.dt-row')).toHaveLength(1)
    expect(closeOverlay).not.toHaveBeenCalled()
    holder.snapshot = snapshotOf(state, { deadAnswered: ids })
    mounted!.rerender(element())
    expect(closeOverlay).toHaveBeenCalledTimes(1)
  })
})

describe('« Lire plus tard »', () => {
  it('opens a page in reader mode', async () => {
    const state = run(createInitialState(ctx), { type: 'tab/open', url: 'https://article.example/', background: true })
    const withPage = run(state, { type: 'readlater/add', tabId: state.tabs[0]!.id, keepOpen: true })
    holder.snapshot = snapshotOf(withPage)
    const container = draw(createElement(ReadLater))
    await click(one(container, '[data-action="open"]'))
    expect(dispatched).toEqual([{ type: 'readlater/open', id: withPage.readLater[0]!.id, reader: true }])
  })
})

describe('the import report of a sidebar of spaces', () => {
  const report = (patch: Partial<ImportReport>): ImportReport => ({ ok: true, message: 'ok', bookmarks: 3, folders: 0, history: 0, skipped: 0, ...patch })
  const imported = async (id: string, categories: string[]) => {
    bridge({ importSources: async () => [{ id, name: id, blurb: 'b', categories, profiles: [], found: true }], importPreview: async () => report({ token: 'k' }), importCommit: async () => report({ undoToken: 'u' }) })
    const container = draw(createElement(ImportSheet))
    await settle()
    await click(one(container, 'input[name="import-source"]'))
    await click(button(container, t('import-sheet.importer')))
    await click(button(container, t('import-sheet.confirmer-l-import')))
    return one(container, '.import-outcomes').textContent
  }

  it('calls what came from Arc or Zen pinned tabs, not bookmarks', async () => {
    for (const id of ['arc', 'zen']) {
      const text = await imported(id, ['sidebar', 'history'])
      expect(text, id).toContain('Onglets épinglés')
      expect(text, id).not.toContain('Signets')
      mounted!.unmount()
    }
    expect(await imported('chrome', ['bookmarks'])).toContain('Signets')
  })
})

const live = { source: { kind: 'feed', url: 'https://blog.example/feed.xml' }, items: [{ title: 'Un', url: 'https://blog.example/1' }] } as unknown as LiveFolder

describe('the live folders', () => {
  it('wear the sign of a feed only while the function is on', () => {
    let state = run(createInitialState(ctx), { type: 'settings/update', patch: { liveFolders: true } }, { type: 'livefolder/create', source: { kind: 'feed', url: 'https://blog.example/feed.xml' }, name: 'Blog' }, { type: 'folder/create', name: 'Ordinaire' })
    const marks = (): string[] => {
      holder.snapshot = snapshotOf(state)
      const container = draw(createElement(Sidebar, { snapshot: holder.snapshot as never, space: state.spaces[0]! }))
      const found = [...container.querySelectorAll('.folder-icon')].map((icon) => icon.innerHTML)
      mounted!.unmount()
      return found
    }
    expect(new Set(marks()).size).toBe(2)
    state = run(state, { type: 'settings/update', patch: { liveFolders: false } })
    const off = marks()
    expect(off).toHaveLength(2)
    expect(new Set(off).size).toBe(1)
  })

  it('read the feed again with « Actualiser »', async () => {
    const container = draw(createElement(LiveItems, { folder: { id: 'f1', spaceId: 's1', name: 'Blog', collapsed: false, live } as unknown as Folder & { live: LiveFolder } }))
    await click(one(container, '.live-refresh'))
    expect(dispatched).toEqual([{ type: 'livefolder/refresh', id: 'f1' }])
  })
})

const tidyState = () => run(createInitialState(ctx), ...['https://github.com/a', 'https://github.com/b', 'https://google.com/1', 'https://google.com/2', 'https://lone.example/'].map((url): Action => ({ type: 'tab/open', url, background: true })))

describe('« Ranger les onglets »', () => {
  const panel = () => {
    const state = tidyState()
    holder.snapshot = snapshotOf(state)
    return draw(createElement(TidyPanel, { spaceId: state.activeSpaceId }))
  }

  it('lists the tabs of a folder only when asked', async () => {
    const container = panel()
    const lists = () => [...container.querySelectorAll<HTMLElement>('.tp-tabs')].map((list) => list.hidden)
    expect(lists()).toEqual([true, true])
    await click(one(container, '.tp-head .lu-icon-btn'))
    expect(lists()).toEqual([false, true])
  })

  it('counts the tabs it offers to tidy, not every tab of the day', () => {
    expect(one(panel(), '.tp-intro').textContent).toContain('4 onglets')
  })

  it('does not say « → dossier » of a group left with one tab', async () => {
    const container = panel()
    await click(one(container, '.tp-tab input'))
    expect(one(container, '.tp-outcome').textContent).toBe(t('tidy-panel.restent-dans-aujourd-hui'))
  })
})

describe('the file library', () => {
  it('writes the folder of a file in its line, not only in the tooltip', async () => {
    holder.snapshot = snapshotOf(createInitialState(ctx))
    bridge({ fileLibrary: async () => ({ ok: true, view: { entries: [{ id: 'e1', kind: 'download', name: 'a.zip', folder: 'Factures', bytes: 10, at: 1 }], total: 1, capturesUnreadable: false } }) })
    const container = draw(createElement(FileLibrary))
    await settle()
    expect(one(container, '.filelibrary .lp-sub').textContent).toContain('Factures')
  })
})
