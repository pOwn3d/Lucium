// @vitest-environment happy-dom
// « Gérer les espaces »: the notice that follows « Mettre de côté » offers « Rouvrir » as long as every notice with an action (eight seconds), and waits
// while the pointer or the focus is on it, as the notice of a deletion does.

import { act, createElement, StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { ACTION_NOTICE_MS } from '@shared/toast'
import { click, mount, pointerOut, pointerOver, settle, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ before: null as unknown, after: null as unknown, dispatched: [] as unknown[] }))
vi.mock('./api', () => ({
  api: () => ({ dispatch: (action: unknown) => (holder.dispatched.push(action), Promise.resolve()), getSnapshot: () => Promise.resolve(holder.after), openOverlay: () => undefined, closeOverlay: () => undefined }),
  useSnapshot: () => holder.before
}))

import { SpacesPanel } from './ManagePanels'

let mounted: Mounted | null = null
const advance = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))
const notice = (): HTMLElement | null => mounted!.container.querySelector<HTMLElement>('.lp-undo')

/** Opens the menu of the row of a space and chooses « Mettre de côté ». */
const setAside = async (root: ParentNode, name: string): Promise<void> => {
  await click(root.querySelector(`[aria-label="${t('space-manage.actions-de-name', { name })}"]`)!)
  await click(root.querySelector('[data-entry="aside"]')!)
}

beforeEach(async () => {
  setLanguage('fr')
  holder.dispatched = []
  vi.useFakeTimers()
  const ctx = { now: 1, newId: ((n) => () => `id${++n}`)(0) }
  let state: SidebarState = createInitialState(ctx)
  state = reduce(state, { type: 'space/update', id: state.spaces[0]!.id, patch: { name: 'Travail' } }, ctx)
  state = reduce(state, { type: 'space/create', name: 'Perso', emoji: '🏡', hue: 100 }, ctx)
  const perso = state.spaces[1]!.id
  state = reduce(state, { type: 'space/select', id: state.spaces[0]!.id }, ctx)
  const asideState = reduce(state, { type: 'space/aside', id: perso }, ctx)
  holder.before = { state, runtime: { tabs: {} }, extensions: [], downloads: [], spaceTabs: {}, platform: 'darwin' }
  holder.after = { ...(holder.before as object), state: asideState }
  mounted = mount(createElement(SpacesPanel))
  await setAside(mounted.container, 'Perso')
  await settle()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
})

describe('the notice of a space put aside', () => {
  it('offers « Rouvrir » for as long as every notice with an action, then goes', () => {
    expect(notice()?.textContent).toContain('Perso')
    advance(ACTION_NOTICE_MS - 1)
    expect(notice()).not.toBeNull()
    advance(1)
    expect(notice()).toBeNull()
  })

  it('waits while the pointer or the focus is on it, and goes on with what it had left', () => {
    advance(5000)
    pointerOver(notice()!)
    advance(ACTION_NOTICE_MS * 3)
    expect(notice()).not.toBeNull()
    act(() => notice()!.querySelector('button')!.focus())
    pointerOut(notice()!)
    advance(ACTION_NOTICE_MS * 3)
    expect(notice()).not.toBeNull()
    act(() => mounted!.container.querySelector<HTMLElement>('.lp-main')!.focus())
    advance(ACTION_NOTICE_MS - 5000 - 1)
    expect(notice()).not.toBeNull()
    advance(1)
    expect(notice()).toBeNull()
  })
})

describe('« Supprimer l’espace… » chosen elsewhere', () => {
  const open = (id: string): void => {
    mounted?.unmount()
    holder.dispatched = []
    // As the surfaces are mounted (root.tsx): in development the panel is unmounted and mounted again.
    mounted = mount(createElement(StrictMode, null, createElement<{ remove?: string }>(SpacesPanel, { remove: id })))
    advance(0)
  }
  const spaces = () => (holder.before as { state: SidebarState }).state.spaces

  it('takes the space away with « Annuler », and deletes it only once the notice is over', async () => {
    const perso = spaces()[1]!.id
    open(perso)
    await settle()
    expect(mounted!.container.querySelector(`[data-id="${perso}"]`)).toBeNull()
    expect(notice()?.textContent).toContain('Perso')
    advance(ACTION_NOTICE_MS - 1)
    expect(holder.dispatched).toEqual([])
    advance(1)
    expect(holder.dispatched).toEqual([{ type: 'space/delete', id: perso }])
  })

  it('gives it back on « Annuler », and does not take it away again', async () => {
    const perso = spaces()[1]!.id
    open(perso)
    await settle()
    await click(notice()!.querySelector('button')!)
    advance(ACTION_NOTICE_MS * 2)
    expect(mounted!.container.querySelector(`[data-id="${perso}"]`)).not.toBeNull()
    expect(holder.dispatched).toEqual([])
  })

  it('deletes nothing when the panel goes before the space was taken away', () => {
    mounted?.unmount()
    holder.dispatched = []
    mounted = mount(createElement<{ remove?: string }>(SpacesPanel, { remove: spaces()[1]!.id }))
    mounted.unmount()
    mounted = null
    advance(ACTION_NOTICE_MS * 2)
    expect(holder.dispatched).toEqual([])
  })

  it('does nothing for a space that is gone', async () => {
    open('gone')
    await settle()
    advance(ACTION_NOTICE_MS)
    expect(notice()).toBeNull()
    expect(holder.dispatched).toEqual([])
  })
})
