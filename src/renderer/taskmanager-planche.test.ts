// @vitest-environment happy-dom
// The task manager of the planche A07: sleeping tabs at the bottom whatever the column, and no process of a tab with a form being filled is ended
// without saying so.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ProcessRow } from '@shared/ipc'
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

beforeEach(async () => {
  setLanguage('fr')
  kill.mockClear()
  holder.bridge = { listProcesses: () => Promise.resolve(ROWS), killProcess: kill as never }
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
    await click(mounted!.container.querySelector('tr[data-pid="11"]')!)
    await click(button(mounted!.container, t('taskmanager.mettre-fin-au-processus')))
    expect(kill).toHaveBeenLastCalledWith(11, undefined)
    expect(mounted!.container.querySelector('.task-total [role="alert"]')?.textContent).toContain(t('taskmanager.saisie-en-cours'))
    await click(button(mounted!.container, t('taskmanager.arreter-quand-meme')))
    expect(kill).toHaveBeenLastCalledWith(11, true)
    expect(mounted!.container.querySelector('.task-total [role="alert"]')).toBeNull()
  })
})
