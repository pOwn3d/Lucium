// @vitest-environment happy-dom
// « Capturer la page » on a new note, the panel mounted for real: the note is saved for the capture, and is not kept when the capture fails.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { NoteFileRequest } from '@shared/note-files'
import type { Note, NotesRequest } from '@shared/notes'
import { createInitialState } from '@shared/sidebar'
import { button, click, mount, type, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, notes: [] as Note[], captureFails: true }))
vi.mock('./api', () => ({
  api: () => ({
    notes: (request: NotesRequest) => {
      if (request.kind === 'create') holder.notes = [{ id: 'n1', text: request.text, createdAt: 1, updatedAt: 1 }]
      if (request.kind === 'remove') holder.notes = holder.notes.filter((note) => note.id !== request.id)
      return Promise.resolve({ ok: true, notes: holder.notes, ...(request.kind === 'create' ? { id: 'n1' } : {}) })
    },
    noteFiles: (_request: NoteFileRequest) => Promise.resolve(holder.captureFails ? { ok: false, message: 'Raté.' } : { ok: true, notes: holder.notes }),
    closeOverlay: () => undefined,
    dispatch: () => Promise.resolve()
  }),
  useSnapshot: () => holder.snapshot
}))
vi.mock('./NoteTextEditor', async () => {
  const react = await import('react')
  return { NoteTextEditor: (props: { value: string; onChange: (text: string) => void }) => react.createElement('textarea', { 'data-field': 'note', value: props.value, onChange: (event: { target: { value: string } }) => props.onChange(event.target.value) }) }
})

import { NotesPanel } from './NotesPanel'

let mounted: Mounted | null = null
async function capture(): Promise<HTMLElement> {
  const state = createInitialState({ now: 1, newId: () => 'sp' })
  holder.snapshot = { state: { ...state, tabs: [{ id: 't1', spaceId: 'sp', url: 'https://example.org/', title: 'A', pinned: false, lastActiveAt: 1 }], activeTabBySpace: { sp: 't1' } }, runtime: { tabs: {} }, extensions: [], platform: 'darwin' }
  holder.notes = []
  mounted = mount(createElement(NotesPanel, { compose: true }))
  await act(async () => {})
  const field = mounted.container.querySelector<HTMLTextAreaElement>('[data-field="note"]')!
  type(field as unknown as HTMLInputElement, 'Relire')
  await click(button(mounted.container, 'Capturer la page'))
  await act(async () => {})
  return mounted.container
}

beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('a capture asked of a new note', () => {
  it('that fails keeps no note: it is a new note again, its words in the editor, with why', async () => {
    holder.captureFails = true
    const container = await capture()
    expect(holder.notes).toEqual([])
    expect(container.querySelector('form')?.getAttribute('aria-label')).toBe('Nouvelle note')
    expect(container.querySelector<HTMLTextAreaElement>('[data-field="note"]')?.value).toBe('Relire')
    expect(container.textContent).toContain('Raté.')
  })

  it('that succeeds keeps the note, now the one in the editor', async () => {
    holder.captureFails = false
    const container = await capture()
    expect(holder.notes).toHaveLength(1)
    expect(container.querySelector('form')?.getAttribute('aria-label')).toBe('Modifier la note')
  })
})
