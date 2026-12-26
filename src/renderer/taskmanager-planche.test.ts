// @vitest-environment happy-dom
// The task manager of the planche A07: sleeping tabs at the bottom whatever the column, and no process of a tab with a form being filled is ended
// without saying so.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ProcessRow, TaskSnapshotResult } from '@shared/ipc'
import { button, click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ bridge: {} as Record<string, (...args: unknown[]) => unknown> }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./api', () => ({ api: () => holder.bridge, useSnapshot: () => null }))

import { TaskManager } from './taskmanager'

// The sleeping tab comes first from the main process and would sort first by name too.
const ROWS: ProcessRow[] = [
  { pid: -1, kind: 'tab', name: 'Aaa en veille', cpu: 0, memoryMb: 0, tabId: 't0', asleep: true },
  { pid: 11, kind: 'tab', name: 'Une page', cpu: 3, memoryMb: 30, tabId: 't1' }
]

let mounted: Mounted | null = null
const order = (): (string | null)[] => [...mounted!.container.querySelectorAll('tbody tr')].map((row) => row.getAttribute('data-pid'))
const kill = vi.fn((_pid: number, confirmed?: boolean) => Promise.resolve(confirmed === true ? undefined : ('unsaved' as const)))

const save = vi.fn<(choose: boolean) => Promise<TaskSnapshotResult>>()
const reveal = vi.fn()

beforeEach(async () => {
  save.mockReset()
  setLanguage('fr')
  kill.mockClear()
  holder.bridge = { listProcesses: () => Promise.resolve(ROWS), killProcess: kill as never, saveTaskSnapshot: save as never, revealTaskSnapshot: reveal }
  mounted = mount(createElement(TaskManager))
  await act(async () => {})
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the task manager of the planche A07', () => {
  it('keeps the sleeping tabs at the bottom, whatever the column', async () => {
    expect(order()).toEqual(['11', '-1'])
    await click(button(mounted!.container, t('taskmanager.tache')))
    expect(order()).toEqual(['11', '-1'])
  })

  it('asks before it ends the process of a tab with input not sent, and ends it only on « Arrêter quand même »', async () => {
    await click(button(mounted!.container, t('taskmanager.processus')))
    await click(mounted!.container.querySelector('tr[data-pid="11"]')!)
    await click(button(mounted!.container, t('taskmanager.mettre-fin-au-processus')))
    expect(kill).toHaveBeenLastCalledWith(11, undefined)
    expect(mounted!.container.querySelector('.task-total [role="alert"]')?.textContent).toContain(t('taskmanager.saisie-en-cours'))
    await click(button(mounted!.container, t('taskmanager.arreter-quand-meme')))
    expect(kill).toHaveBeenLastCalledWith(11, true)
    expect(mounted!.container.querySelector('.task-total [role="alert"]')).toBeNull()
  })
})

describe('the foot of the task manager (planche TG01)', () => {
  const foot = (): HTMLElement => mounted!.container.querySelector('.task-total')!

  it('offers the statement with what it holds, then says where the file is, for as long as the window', async () => {
    save.mockResolvedValue({ status: 'saved', file: 'lucium-releve-2026-12-22-1716.json', inDownloads: true })
    expect(foot().querySelector('.task-message .task-note')?.textContent).toBe(t('taskmanager.releve-explication'))
    await click(button(mounted!.container, t('taskmanager.enregistrer-un-releve')))
    expect(save).toHaveBeenLastCalledWith(false)
    expect(foot().querySelector('[role="status"]')?.textContent).toBe(t('taskmanager.releve-enregistre'))
    expect(foot().textContent).toContain('lucium-releve-2026-12-22-1716.json, dans Téléchargements')
    expect(foot().textContent).not.toContain(t('taskmanager.enregistrer-un-releve'))
    await click(button(mounted!.container, t('panels.afficher-dans-le-finder')))
    expect(reveal).toHaveBeenCalledTimes(1)
  })

  it('says so, and logs it, when the call itself fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const thrown = new Error("Error invoking remote method 'task:snapshot': Error: the window is gone")
    save.mockRejectedValue(thrown)
    await click(button(mounted!.container, t('taskmanager.enregistrer-un-releve')))
    expect(foot().querySelector('[role="alert"]')?.textContent).toBe(t('taskmanager.releve-echec', { reason: 'the window is gone' }))
    expect(error).toHaveBeenCalledWith('[task manager] the statement could not be saved:', thrown)
    error.mockRestore()
  })

  it('says why it failed in place of the button, and writes in the folder that is picked', async () => {
    save.mockResolvedValueOnce({ status: 'failed', inDownloads: true }).mockResolvedValueOnce({ status: 'cancelled' }).mockResolvedValueOnce({ status: 'saved', file: 'r.json', folder: 'Bureau' })
    await click(button(mounted!.container, t('taskmanager.enregistrer-un-releve')))
    expect(foot().querySelector('[role="alert"]')?.textContent).toBe(t('taskmanager.releve-telechargements-inaccessible'))
    await click(button(mounted!.container, t('taskmanager.choisir-un-dossier')))
    expect(save).toHaveBeenLastCalledWith(true)
    // Giving the dialog up leaves the message.
    expect(foot().querySelector('[role="alert"]')).not.toBeNull()
    await click(button(mounted!.container, t('taskmanager.choisir-un-dossier')))
    expect(foot().textContent).toContain('r.json, dans Bureau')
  })
})
