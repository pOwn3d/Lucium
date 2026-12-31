// @vitest-environment happy-dom
// The three views of the task manager: by tab (the default) and by space fold Lucium's own tasks into one line, and only the view of the processes
// offers to end one. An action is taken only on a row on screen.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frenchSpaces } from '@shared/french-typography'
import { setLanguage, t } from '@shared/i18n'
import type { ProcessRow } from '@shared/ipc'
import { button, click, mount, type, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ bridge: {} as Record<string, (...args: unknown[]) => unknown> }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./api', () => ({ api: () => holder.bridge, useSnapshot: () => null }))

import { TaskManager } from './taskmanager'

const ROWS: ProcessRow[] = [
  { pid: 1, kind: 'browser', name: 'Lucium', cpu: 1, memoryMb: 200 },
  { pid: 2, kind: 'gpu', name: 'Graphique', cpu: 1, memoryMb: 100 },
  { pid: 11, kind: 'tab', name: 'Une page', cpu: 3, memoryMb: 30, tabId: 't1', space: 'Perso' },
  { pid: 12, kind: 'extension', name: 'Surligneur', cpu: 0, memoryMb: 20 },
  { pid: -1, kind: 'tab', name: 'Endormie', cpu: 0, memoryMb: 0, tabId: 't2', asleep: true, space: 'Perso' }
]

let mounted: Mounted | null = null
const root = () => mounted!.container
const pids = () => [...root().querySelectorAll('tbody tr[data-pid]')].map((row) => row.getAttribute('data-pid'))
const headers = () => [...root().querySelectorAll('th')].map((each) => each.textContent!.replace(/[▲▼\s]+$/, ''))
const fold = () => root().querySelector<HTMLButtonElement>('.task-own button')!

beforeEach(async () => {
  setLanguage('fr')
  holder.bridge = { listProcesses: () => Promise.resolve(ROWS) }
  mounted = mount(createElement(TaskManager))
  await act(async () => {})
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the views of the task manager', () => {
  it('opens by tab, Lucium’s own tasks folded in one line with their memory, each row saying its state', async () => {
    expect(headers()).toEqual(['Nom', 'Espace', 'Mémoire', 'Processeur', 'État'])
    expect(pids()).toEqual(['11', '12', '-1'])
    expect(fold().textContent).toBe(frenchSpaces('Lucium (interface, réseau, processeur graphique) · 2 tâches · 300 Mo'))
    expect([...root().querySelectorAll('.task-state')].map((each) => each.textContent!.trim())).toEqual(['Actif', 'Extension', 'En veille'])
    await click(fold())
    expect(pids()).toEqual(['11', '12', '-1', '1', '2'])
    expect(fold().getAttribute('aria-expanded')).toBe('true')
  })

  it('writes no figure in its head before the first reading, nor when it failed', async () => {
    const pills = () => [...root().querySelectorAll('.task-pill b')].map((each) => each.textContent)
    expect(pills()[0]).toBe(frenchSpaces('350 Mo'))
    mounted!.unmount()
    holder.bridge = { listProcesses: () => new Promise(() => undefined) }
    mounted = mount(createElement(TaskManager))
    expect(pills()).toEqual(['—', '—'])
    mounted.unmount()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    holder.bridge = { listProcesses: () => Promise.reject(new Error('no answer')) }
    mounted = mount(createElement(TaskManager))
    await act(async () => {})
    expect(pills()).toEqual(['—', '—'])
    vi.restoreAllMocks()
  })

  it('shows what a filter matches among the folded tasks', () => {
    act(() => type(root().querySelector<HTMLInputElement>('.task-filter')!, 'graph'))
    expect(pids()).toEqual(['2'])
  })

  it('groups by space in the second view', async () => {
    await click(button(root(), t('taskmanager.par-espace')))
    expect([...root().querySelectorAll('.task-group')].map((each) => each.textContent)).toEqual(['Perso', 'Sans espace'])
    expect(fold()).not.toBeNull()
  })

  it('offers to end a process in the view of the processes only, with the type and the id', async () => {
    expect(root().querySelector('.button.danger')).toBeNull()
    await click(button(root(), t('taskmanager.processus')))
    expect(headers()).toEqual(['Nom', 'Espace', 'Type', 'Mémoire', 'Processeur', 'ID'])
    expect(pids()).toHaveLength(5)
    expect(root().querySelector('.task-own')).toBeNull()
    expect(button(root(), t('taskmanager.mettre-fin-au-processus')).className).toContain('danger')
  })

  it('says what the buttons act on, and acts on no row that is not on screen', async () => {
    await click(fold())
    await click(root().querySelector('tr[data-pid="11"]')!)
    expect(root().querySelector('.task-picked')!.textContent).toBe(t('taskmanager.selection', { name: 'Une page' }))
    act(() => type(root().querySelector<HTMLInputElement>('.task-filter')!, 'graph'))
    expect(root().querySelector('.task-picked')).toBeNull()
    expect(button(root(), t('taskmanager.mettre-en-veille')).disabled).toBe(true)
  })
})
