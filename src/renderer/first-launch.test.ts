// The first-launch guide records what the user chose in it and runs the import chosen (before, its last button only
// closed the sheet). The rules are in first-launch.ts; the sheet is drawn by calling it as a function, with a state that outlives its draws and an
// interface (api) that records what it is asked. What the sheet itself draws is in first-launch-steps.test.ts.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import type { ImportReport } from '@shared/import-sources'
import type { SidebarState } from '@shared/model'
import { FIRST_LAUNCH_COLORS, NO_CHOICES, firstLaunchActions, firstLaunchRequest, runFirstLaunchImport } from './first-launch'

const PREVIEW: ImportReport = { ok: true, message: 'Prêt à importer 3 signets.', bookmarks: 3, folders: 0, history: 0, skipped: 0, token: 'aaaaaaaa-bbbb' }
const DONE: ImportReport = { ok: true, message: '3 signets importés.', bookmarks: 3, folders: 0, history: 0, skipped: 0, undoToken: 'cccccccc-dddd' }

const ctx = { now: 1_000, newId: ((n) => () => `id${++n}`)(0) }
const state = (): SidebarState => createInitialState(ctx)

describe('what the choices of the guide record', () => {
  it('records nothing for a choice left as it was', () => {
    expect(firstLaunchActions(NO_CHOICES, state())).toEqual([])
  })

  it('records the appearance and the blocker in the settings (the blocker writes its alias too)', () => {
    expect(firstLaunchActions({ ...NO_CHOICES, appearance: 'dark', blocker: false }, state())).toEqual([{ type: 'settings/update', patch: { interfaceAppearance: 'dark', blockAds: false, blockTrackers: false } }])
  })

  it('records the second switch of the protection step: the cookie banners, alone or with the blocker', () => {
    // The search in the text of the pages: nothing is written while it is left alone, and it is off until turned on.
    expect(firstLaunchActions({ ...NO_CHOICES, pageText: true }, state())).toEqual([{ type: 'settings/update', patch: { pageContentIndex: true } }])
    expect(NO_CHOICES.pageText).toBeNull()
    expect(firstLaunchActions({ ...NO_CHOICES, cookieBanners: false }, state())).toEqual([{ type: 'settings/update', patch: { blockCookieBanners: false } }])
    expect(firstLaunchActions({ ...NO_CHOICES, cookieBanners: true, blocker: true }, state())).toEqual([{ type: 'settings/update', patch: { blockAds: true, blockTrackers: true, blockCookieBanners: true } }])
  })

  it('gives the colour chosen to the space on screen, every colour of its gradient', () => {
    const s = state()
    const space = s.spaces.find((sp) => sp.id === s.activeSpaceId)!
    const [action] = firstLaunchActions({ ...NO_CHOICES, color: 'bluegreen' }, s)
    const hex = FIRST_LAUNCH_COLORS.find((color) => color.id === 'bluegreen')!.hex
    expect(action).toEqual({ type: 'space/update', id: space.id, patch: { theme: { baseColors: space.theme.baseColors.map(() => hex) } } })
  })
})

describe('the import the guide asks for', () => {
  it('is none without a browser, or with nothing of it ticked', () => {
    expect(firstLaunchRequest(NO_CHOICES)).toBeNull()
    expect(firstLaunchRequest({ ...NO_CHOICES, source: 'chrome', categories: [] })).toBeNull()
  })

  it('names the browser, its profile and what to bring', () => {
    expect(firstLaunchRequest({ ...NO_CHOICES, source: 'chrome', profile: 'Default', categories: ['bookmarks'] })).toEqual({ source: 'chrome', profile: 'Default', categories: ['bookmarks'] })
    expect(firstLaunchRequest({ ...NO_CHOICES, source: 'arc', categories: ['sidebar', 'history'] })).toEqual({ source: 'arc', categories: ['sidebar', 'history'] })
  })

  it('is read, then carried out with the key of its preview', async () => {
    const api = { firstLaunchPreview: vi.fn(async () => PREVIEW), firstLaunchConfirm: vi.fn(async () => DONE) }
    expect(await runFirstLaunchImport(api, { source: 'chrome', categories: ['bookmarks'] })).toBe(DONE)
    expect(api.firstLaunchConfirm).toHaveBeenCalledWith(PREVIEW.token)
  })

  it('is not carried out when its preview has nothing to import or is refused: the answer is the preview', async () => {
    const refused: ImportReport = { ok: false, message: 'Accès refusé.', bookmarks: 0, folders: 0, history: 0, skipped: 0, needsDiskAccess: true }
    const api = { firstLaunchPreview: vi.fn(async () => refused), firstLaunchConfirm: vi.fn(async () => DONE) }
    expect(await runFirstLaunchImport(api, { source: 'safari', categories: ['bookmarks'] })).toBe(refused)
    expect(api.firstLaunchConfirm).not.toHaveBeenCalled()
  })
})
