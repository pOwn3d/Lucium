// @vitest-environment happy-dom
// « Enregistrer un relevé » at the foot of the task manager: the same words as in the resource panel, and the outcome said in the window.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { button, click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ bridge: {} as Record<string, (...args: unknown[]) => unknown> }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./api', () => ({ api: () => holder.bridge, useSnapshot: () => null }))

import { TaskManager } from './taskmanager'

let mounted: Mounted
const ask = vi.fn((..._args: unknown[]): Promise<unknown> => Promise.resolve({ saved: true }))
const said = (): string => mounted.container.querySelector('.task-report [role="status"]')!.textContent ?? ''

beforeEach(async () => {
  setLanguage('fr')
  ask.mockClear()
  holder.bridge = { listProcesses: () => Promise.resolve([]), taskManagerReport: ask }
  mounted = mount(createElement(TaskManager))
  await act(async () => {})
})
afterEach(() => mounted.unmount())

describe('the report of the task manager', () => {
  it('says what the file holds, saves on a press and offers to show it', async () => {
    expect(mounted.container.querySelector('.task-report')!.textContent).toContain('Contient les domaines des onglets ouverts, pas leurs titres ni leurs adresses.')
    expect(ask).not.toHaveBeenCalled()
    expect(said()).toBe('')
    await click(button(mounted.container, 'Enregistrer un relevé'))
    expect(ask).toHaveBeenLastCalledWith({ kind: 'save-state' })
    expect(said()).toContain('✓ Relevé enregistré')
    await click(button(mounted.container, 'Afficher dans le Finder'))
    expect(ask).toHaveBeenLastCalledWith({ kind: 'reveal-state' })
  })

  it('says that Downloads cannot be written and offers another folder', async () => {
    ask.mockResolvedValueOnce({ saved: false })
    await click(button(mounted.container, 'Enregistrer un relevé'))
    expect(said()).toContain('Impossible d’écrire dans Téléchargements.')
    await click(button(mounted.container, 'Choisir un autre dossier…'))
    expect(ask).toHaveBeenLastCalledWith({ kind: 'save-state-elsewhere' })
    expect(said()).toContain('✓ Relevé enregistré')
  })

  it('logs a request that fails and says it could not be written', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    ask.mockRejectedValueOnce(new Error('gone'))
    await click(button(mounted.container, 'Enregistrer un relevé'))
    expect(warn).toHaveBeenCalledTimes(1)
    expect(said()).toContain('Impossible d’écrire dans Téléchargements.')
    warn.mockRestore()
  })
})
