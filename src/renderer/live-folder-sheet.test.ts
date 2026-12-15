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

/** A state with one live folder that follows the pull requests of a repository. */
function snapshot(): UiSnapshot {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const folder = { id: 'live', name: 'Mes revues', spaceId: state.activeSpaceId, live: { source: { kind: 'github', repo: 'owner/name', what: 'pulls' }, items: [] } }
  return { state: { ...state, settings: { ...state.settings, liveFolders: true }, folders: [folder] }, extensions: [], downloads: [] } as unknown as UiSnapshot
}

/** Mounts the sheet; the snapshot is answered only when `arrive` is called, as the main process answers after the first draw. */
function sheet(folderId?: string): { container: HTMLElement; arrive: () => Promise<void> } {
  let answer: (value: UiSnapshot) => void = () => undefined
  dispatch = vi.fn(async () => undefined)
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = {
    getSnapshot: () => new Promise<UiSnapshot>((resolve) => (answer = resolve)),
    onSnapshot: () => () => undefined,
    dispatch: dispatch as never,
    closeOverlay: (() => undefined) as never
  }
  mounted = mount(createElement(LiveFolderSheet, folderId ? { folderId } : {}))
  return { container: mounted.container, arrive: () => settle(() => answer(snapshot())) }
}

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
