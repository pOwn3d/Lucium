// @vitest-environment happy-dom
// The two questions of a new profile (mockup of 28 December 2026): both switches off, « Continuer » records nothing that would connect anywhere, the
// videos turned on ask for a restart, and closing the sheet is no answer.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { button, click, mount, settle, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, bridge: {} as Record<string, (...args: never[]) => unknown> }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./api', () => ({ api: () => holder.bridge, useSnapshot: () => holder.snapshot }))

import { LaunchChoicesSheet } from './LaunchChoicesSheet'

let mounted: Mounted | null = null
/** Everything the sheet asked the shell for, in order. */
let asked: unknown[]
let refuse: boolean

/** A new profile: the step is 'choices' and protected videos are off (main/store.ts `freshState`). */
function newProfile(module: { restartPending?: true } | null = {}): void {
  const state: SidebarState = createInitialState({ now: 1, newId: () => 'id' })
  holder.snapshot = { state: { ...state, settings: { ...state.settings, firstRunStep: 'choices', protectedVideos: false } }, ...(module ? { protectedVideos: module } : {}) }
}

beforeEach(() => {
  setLanguage('fr')
  asked = []
  refuse = false
  newProfile()
  holder.bridge = {
    dispatch: (action: unknown) => (refuse ? Promise.reject(new Error('refused')) : (asked.push(action), Promise.resolve())),
    openOverlay: (overlay: unknown) => void asked.push(overlay),
    closeOverlay: () => void asked.push('close'),
    restartForGraphics: () => void asked.push('restart')
  } as never
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const open = async (): Promise<HTMLElement> => {
  mounted = mount(createElement(LaunchChoicesSheet))
  await settle()
  return mounted.container
}
const switches = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('[role="switch"]')]
const press = async (root: HTMLElement, key: Parameters<typeof t>[0]) => {
  await click(button(root, t(key)))
  await settle()
}
const answered = (patch: object) => ({ type: 'settings/update', patch })

describe('the two questions of a new profile', () => {
  it('asks both with their switches off', async () => {
    const root = await open()
    expect(root.querySelector('h2')!.textContent).toBe('Deux choix avant de commencer')
    expect(switches(root).map((s) => [s.getAttribute('aria-label'), s.getAttribute('aria-checked')])).toEqual([['Lire les vidéos protégées', 'false'], ['Mettre à jour les extensions', 'false']])
  })

  it('records no choice on « Continuer » with everything off, and goes on to the guide', async () => {
    await press(await open(), 'first-launch.continuer')
    expect(asked).toEqual([answered({ firstRunStep: 'done', firstLaunchDone: true }), { panel: 'firstlaunch' }])
  })

  it('turns the daily update check on, without a restart', async () => {
    const root = await open()
    await click(switches(root)[1]!)
    await press(root, 'first-launch.continuer')
    expect(asked).toEqual([answered({ firstRunStep: 'done', firstLaunchDone: true, webStoreUpdates: 'daily' }), { panel: 'firstlaunch' }])
  })

  it('restarts for the videos, once the answer is recorded, and leaves the guide for after', async () => {
    const root = await open()
    await click(switches(root)[0]!)
    await press(root, 'launch-choices.relancer')
    expect(asked).toEqual([answered({ firstRunStep: 'guide', protectedVideos: true }), 'restart'])
  })

  it('asks only about the extensions on a build without the module', async () => {
    newProfile(null)
    const root = await open()
    expect(root.querySelector('h2')!.textContent).toBe('Un choix avant de commencer')
    expect(switches(root).map((s) => s.getAttribute('aria-label'))).toEqual(['Mettre à jour les extensions'])
    await press(root, 'first-launch.continuer')
    expect(asked[0]).toEqual(answered({ firstRunStep: 'done', firstLaunchDone: true }))
  })

  it('records nothing when it is closed with Escape', async () => {
    const root = await open()
    await click(switches(root)[0]!)
    root.querySelector('form')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(asked).toEqual(['close'])
  })

  it('says that the answer could not be recorded, and goes nowhere', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    refuse = true
    const root = await open()
    await press(root, 'first-launch.continuer')
    expect(root.querySelector('[role="alert"]')!.textContent).toBe(t('first-launch.choix-non-enregistres'))
    expect(asked).toEqual([])
    expect(warn).toHaveBeenCalledWith('[launch-choices] the answer could not be recorded:', expect.any(Error))
    warn.mockRestore()
  })
})
