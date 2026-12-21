// @vitest-environment happy-dom
// « Source du dossier en direct », mounted in a document as a panel is: the first render has no snapshot, which arrives a moment later. The fields
// must start from the source and the name of the folder once it is there, not from the nothing of the first render.

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { t } from '@shared/i18n'
import { LiveFolderSheet } from './LiveFolderSheet'
import { button, click, mount, settle, type, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
let dispatch: ReturnType<typeof vi.fn>
/** What the main process answers to the token requests, and what the sheet asked. */
let liveToken: ReturnType<typeof vi.fn>
let tokenReply: (request: { op: string }) => unknown
/** The source of the folder `live`. */
let held: unknown = { kind: 'github', repo: 'owner/name', what: 'pulls' }
// Not a token: a made-up string of the shape of one.
const TOKEN = 'glpat-not-a-real-token-0000'

/** A state with one live folder that follows the pull requests of a repository. */
function snapshot(): UiSnapshot {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const folder = { id: 'live', name: 'Mes revues', spaceId: state.activeSpaceId, live: { source: held, items: [] } }
  return { state: { ...state, settings: { ...state.settings, liveFolders: true }, folders: [folder] }, extensions: [], downloads: [] } as unknown as UiSnapshot
}

/** Mounts the sheet; the snapshot is answered only when `arrive` is called, as the main process answers after the first draw. */
function sheet(folderId?: string): { container: HTMLElement; arrive: () => Promise<void> } {
  let answer: (value: UiSnapshot) => void = () => undefined
  dispatch = vi.fn(async () => undefined)
  liveToken = vi.fn(async (request: { op: string }) => tokenReply(request))
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = {
    getSnapshot: () => new Promise<UiSnapshot>((resolve) => (answer = resolve)),
    onSnapshot: () => () => undefined,
    dispatch: dispatch as never,
    liveToken: liveToken as never,
    closeOverlay: (() => undefined) as never
  }
  mounted = mount(createElement(LiveFolderSheet, folderId ? { folderId } : {}))
  return { container: mounted.container, arrive: () => settle(() => answer(snapshot())) }
}

tokenReply = (request) => (request.op === 'has' ? { ok: true, stored: false } : { ok: true, stored: request.op === 'set' })
const field = (container: Element, name: string): HTMLInputElement | null => container.querySelector(`[data-field="${name}"]`)
/** What is followed is a drop-down (ui/Select.tsx): its button carries the field name and the chosen value. */
const what = (container: Element): HTMLButtonElement => container.querySelector<HTMLButtonElement>('[role="combobox"][data-field="what"]')!
/** Chooses an option of "Suivre" as the pointer does: the button opens the list, then the row is clicked. */
async function follow(container: Element, value: string): Promise<void> {
  await click(what(container))
  await click(container.ownerDocument.getElementById(what(container).getAttribute('aria-controls')!)!.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)!)
}

afterEach(() => {
  mounted?.unmount()
  mounted = null
  held = { kind: 'github', repo: 'owner/name', what: 'pulls' }
  tokenReply = (request) => (request.op === 'has' ? { ok: true, stored: false } : { ok: true, stored: request.op === 'set' })
})

describe('the sheet of a live folder opened on a folder', () => {
  it('draws nothing before the first snapshot, then the source, what is followed and the name of the folder', async () => {
    const { container, arrive } = sheet('live')
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    await arrive()
    expect(field(container, 'source')!.value).toBe('owner/name')
    expect(what(container).getAttribute('data-value')).toBe('pulls')
    // The drop-down is named by its visible label.
    expect(container.querySelector(`#${what(container).getAttribute('aria-labelledby')}`)!.textContent).toBe(t('live-folder-sheet.suivre'))
    expect(field(container, 'name')!.value).toBe('Mes revues')
    // Nothing has to be typed again: the folder can be saved as it is, or after one change.
    expect(button(container, t('templates.enregistrer')).disabled).toBe(false)
  })

  it('sends the change of the name alone with the source the folder had', async () => {
    const { container, arrive } = sheet('live')
    await arrive()
    type(field(container, 'name') as HTMLInputElement, 'Revues')
    await click(button(container, t('templates.enregistrer')))
    expect(dispatch).toHaveBeenCalledWith({ type: 'livefolder/edit', id: 'live', source: { kind: 'github', repo: 'owner/name', what: 'pulls' }, name: 'Revues' })
  })

  it('sends what the drop-down was set on, with the source the folder had', async () => {
    const { container, arrive } = sheet('live')
    await arrive()
    await follow(container, 'issues')
    expect(what(container).getAttribute('data-value')).toBe('issues')
    await click(button(container, t('templates.enregistrer')))
    expect(dispatch).toHaveBeenCalledWith({ type: 'livefolder/edit', id: 'live', source: { kind: 'github', repo: 'owner/name', what: 'issues' }, name: 'Mes revues' })
  })

  it('opens empty for a new folder', async () => {
    const { container, arrive } = sheet()
    await arrive()
    expect(field(container, 'source')!.value).toBe('')
    expect(field(container, 'name')!.value).toBe('')
    expect(button(container, t('live-folder-sheet.creer-le-dossier')).getAttribute('aria-disabled')).toBe('true')
  })
})

/** A drop-down of the sheet, by the name of its field. */
async function pick(container: Element, name: string, value: string): Promise<void> {
  const control = container.querySelector<HTMLButtonElement>(`[role="combobox"][data-field="${name}"]`)!
  await click(control)
  await click(container.ownerDocument.getElementById(control.getAttribute('aria-controls')!)!.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)!)
}

describe('the sheet of a GitLab folder', () => {
  it('makes a folder of the open merge requests of a public project: no token field, and the token channel is never asked', async () => {
    const { container, arrive } = sheet()
    await arrive()
    await pick(container, 'kind', 'gitlab')
    expect(field(container, 'source')).toBeNull()
    expect(field(container, 'gitlab-host')!.value).toBe('gitlab.com')
    expect(field(container, 'gitlab-token')).toBeNull()
    type(field(container, 'gitlab-host')!, 'gitlab.example.fr')
    type(field(container, 'gitlab-project')!, 'groupe/projet')
    await click(button(container, t('live-folder-sheet.creer-le-dossier')))
    expect(dispatch).toHaveBeenCalledWith({ type: 'livefolder/create', source: { kind: 'gitlab', host: 'gitlab.example.fr', mode: 'project', project: 'groupe/projet' }, name: '', spaceId: expect.any(String) })
    expect(liveToken).not.toHaveBeenCalled()
  })

  it('is not ready with a host or a project that is not one, and says so', async () => {
    const { container, arrive } = sheet()
    await arrive()
    await pick(container, 'kind', 'gitlab')
    type(field(container, 'gitlab-host')!, 'localhost')
    type(field(container, 'gitlab-project')!, 'groupe/projet')
    expect(button(container, t('live-folder-sheet.creer-le-dossier')).getAttribute('aria-disabled')).toBe('true')
    expect(container.textContent).toContain(t('live-folder-sheet.gitlab-invalide'))
  })

  it('needs a token for "mine": hidden while typed, handed to the main process before the folder is made, in no action of the state, and wiped from the field', async () => {
    const { container, arrive } = sheet()
    await arrive()
    await pick(container, 'kind', 'gitlab')
    await pick(container, 'gitlab-mode', 'mine')
    const tokenField = field(container, 'gitlab-token')!
    expect(tokenField.type).toBe('password')
    expect(tokenField.autocomplete).toBe('off')
    type(field(container, 'gitlab-host')!, 'gitlab.example.fr')
    await settle()
    // No token kept and none typed: the folder would only say "no token" at its first look.
    expect(button(container, t('live-folder-sheet.creer-le-dossier')).getAttribute('aria-disabled')).toBe('true')
    type(tokenField, `  ${TOKEN}  `)
    await click(button(container, t('live-folder-sheet.creer-le-dossier')))
    expect(liveToken).toHaveBeenCalledWith({ op: 'set', host: 'gitlab.example.fr', token: TOKEN })
    expect(dispatch).toHaveBeenCalledOnce()
    expect(dispatch).toHaveBeenCalledWith({ type: 'livefolder/create', source: { kind: 'gitlab', host: 'gitlab.example.fr', mode: 'mine' }, name: '', spaceId: expect.any(String) })
    // The token is in nothing the state is given, and the field is emptied once it is handed over.
    expect(JSON.stringify(dispatch.mock.calls)).not.toContain(TOKEN)
    expect(tokenField.value).toBe('')
    expect(liveToken.mock.invocationCallOrder[liveToken.mock.calls.findIndex(([r]) => (r as { op: string }).op === 'set')]).toBeLessThan(dispatch.mock.invocationCallOrder[0]!)
  })

  it('makes no folder when the keychain could not keep the token, and says it did not', async () => {
    tokenReply = (request) => (request.op === 'set' ? { ok: false, error: 'unavailable' } : { ok: true, stored: false })
    const { container, arrive } = sheet()
    await arrive()
    await pick(container, 'kind', 'gitlab')
    await pick(container, 'gitlab-mode', 'mine')
    type(field(container, 'gitlab-token')!, TOKEN)
    await click(button(container, t('live-folder-sheet.creer-le-dossier')))
    expect(dispatch).not.toHaveBeenCalled()
    expect(container.textContent).toContain(t('live-folder-sheet.jeton-non-garde-indisponible'))
  })

  it('refuses a token that is not one before anything is handed over', async () => {
    const { container, arrive } = sheet()
    await arrive()
    await pick(container, 'kind', 'gitlab')
    await pick(container, 'gitlab-mode', 'mine')
    type(field(container, 'gitlab-token')!, 'bad token\nX-Evil: 1')
    expect(button(container, t('live-folder-sheet.creer-le-dossier')).getAttribute('aria-disabled')).toBe('true')
    expect(container.textContent).toContain(t('live-folder-sheet.jeton-gitlab-invalide'))
    expect(liveToken.mock.calls.filter(([r]) => (r as { op: string }).op === 'set')).toEqual([])
  })

  it('opens on a folder of "mine" with the token field empty, says a token is kept, saves with no new token, and removes the kept one on request', async () => {
    held = { kind: 'gitlab', host: 'gitlab.example.fr', mode: 'mine' }
    tokenReply = (request) => (request.op === 'has' ? { ok: true, stored: true } : { ok: true, stored: false })
    const { container, arrive } = sheet('live')
    await arrive()
    expect(field(container, 'gitlab-host')!.value).toBe('gitlab.example.fr')
    expect(field(container, 'gitlab-token')!.value).toBe('')
    expect(container.textContent).toContain(t('live-folder-sheet.jeton-gitlab-enregistre'))
    expect(button(container, t('templates.enregistrer')).disabled).toBe(false)
    await click(button(container, t('templates.enregistrer')))
    expect(dispatch).toHaveBeenCalledWith({ type: 'livefolder/edit', id: 'live', source: { kind: 'gitlab', host: 'gitlab.example.fr', mode: 'mine' }, name: 'Mes revues' })
    expect(liveToken.mock.calls.filter(([r]) => (r as { op: string }).op === 'set')).toEqual([])
    await click(button(container, t('live-folder-sheet.retirer-le-jeton')))
    expect(liveToken).toHaveBeenCalledWith({ op: 'clear', host: 'gitlab.example.fr' })
    expect(container.textContent).not.toContain(t('live-folder-sheet.jeton-gitlab-enregistre'))
  })

  it('names what is sent, and that the token stays in the keychain, in the note under the fields', async () => {
    const { container, arrive } = sheet()
    await arrive()
    await pick(container, 'kind', 'gitlab')
    type(field(container, 'gitlab-project')!, 'groupe/projet')
    expect(container.textContent).toContain(t('live-folder-sheet.note-gitlab-public', { minutes: 30 }))
    await pick(container, 'gitlab-mode', 'mine')
    expect(container.textContent).toContain(t('live-folder-sheet.note-gitlab-jeton', { minutes: 30 }))
  })
})
