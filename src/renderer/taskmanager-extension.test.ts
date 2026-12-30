// @vitest-environment happy-dom
// The row of an extension in the task manager: it can be reloaded, or switched off with « Annuler ». Its process is never ended by itself: it would start again.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ProcessRow } from '@shared/ipc'
import { button, click, mount, type Mounted } from './dom.test-support'

const ask = vi.hoisted(() => vi.fn())
const ID = 'abcdefghijklmnopabcdefghijklmnop'
const ROWS = vi.hoisted(() => [] as unknown[])
vi.mock('./api', () => ({ api: () => ({ listProcesses: () => Promise.resolve([...ROWS]), extensionsPage: ask, tooltip: () => undefined }), useSnapshot: () => null }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))

import { TaskManager } from './taskmanager'

let mounted: Mounted | null = null
const foot = (): string => mounted!.container.querySelector('.task-message')!.textContent ?? ''
const pick = async (pid: number): Promise<void> => click(mounted!.container.querySelector(`tr[data-pid="${pid}"]`)!)

beforeEach(async () => {
  setLanguage('fr')
  ask.mockReset()
  ask.mockResolvedValue({ ok: true })
  ROWS.splice(0, ROWS.length, { pid: 20, kind: 'extension', name: 'Extension : Lourde', cpu: 90, memoryMb: 900, extension: { id: ID, profileId: 'default' } } satisfies ProcessRow, { pid: 21, kind: 'extension', name: 'Extension : A · Extension : B', cpu: 1, memoryMb: 9 } satisfies ProcessRow)
  mounted = mount(createElement(TaskManager))
  await act(async () => {})
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('an extension in the task manager', () => {
  it('is reloaded by its button', async () => {
    await pick(20)
    await click(button(mounted!.container, t('taskmanager.recharger-l-extension')))
    expect(ask.mock.calls).toEqual([[{ op: 'reload', profileId: 'default', extensionId: ID }]])
  })

  it('is switched off, and on again with « Annuler »', async () => {
    await pick(20)
    await click(button(mounted!.container, t('taskmanager.desactiver-l-extension')))
    expect(foot()).toContain(t('taskmanager.extension-desactivee'))
    await click(button(mounted!.container, t('menu.annuler')))
    expect(ask.mock.calls.map(([request]) => (request as { enabled: boolean }).enabled)).toEqual([false, true])
  })

  it('says why when it could not be changed, and the next reading of the list does not take the words away', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.useFakeTimers()
    try {
      ask.mockResolvedValue({ ok: false, message: 'dossier absent' })
      mounted!.unmount()
      mounted = mount(createElement(TaskManager))
      await act(async () => {})
      await pick(20)
      await click(button(mounted.container, t('taskmanager.recharger-l-extension')))
      await act(async () => void vi.advanceTimersByTime(3000))
      expect(foot()).toContain('dossier absent')
      ask.mockRejectedValue(new Error('coupé'))
      await click(button(mounted.container, t('taskmanager.desactiver-l-extension')))
      expect(foot()).toContain('coupé')
    } finally {
      vi.useRealTimers()
    }
  })

  it('has no such button for a process that runs two of them', async () => {
    await pick(21)
    expect(mounted!.container.textContent).not.toContain(t('taskmanager.recharger-l-extension'))
  })
})
