// @vitest-environment happy-dom
// The welcome of the first launch asks the system whether Lucium is the default browser, and asks again when the user comes back to the window: on
// Windows the choice is made in the system Settings, which the button opens, so the sheet must follow it without a click.

import { createElement } from 'react'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { button, click, mount, settle, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, bridge: {} as Record<string, (...args: unknown[]) => unknown> }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./api', () => ({ api: () => holder.bridge, useSnapshot: () => holder.snapshot }))

import { FirstLaunchSheet } from './FirstLaunchSheet'

let mounted: Mounted | null = null
let chosen: boolean

beforeEach(() => {
  setLanguage('fr')
  chosen = false
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  holder.snapshot = { state: createInitialState({ now: 1, newId: () => 'id' }), runtime: { tabs: {} }, extensions: [], platform: 'win32' }
  holder.bridge = { importSources: () => Promise.resolve([]), defaultBrowser: () => Promise.resolve(chosen), setDefaultBrowser: () => Promise.resolve('system-settings'), openOverlay: () => undefined, closeOverlay: () => undefined, dispatch: () => Promise.resolve() }
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

const toStepThree = async (): Promise<HTMLElement> => {
  mounted = mount(createElement(FirstLaunchSheet))
  await settle()
  const root = mounted.container
  for (let step = 1; step < 3; step++) {
    await click(button(root, t('first-launch.passer')))
    await settle()
  }
  return root
}
const comeBack = async (): Promise<void> => {
  await act(async () => void window.dispatchEvent(new Event('focus')))
  await settle()
}
const line = (root: HTMLElement) => root.querySelector('[data-line="default"]')!.textContent

describe('the default browser of the first launch', () => {
  it('shows Lucium as the default browser once Windows holds it, when the user comes back to the window', async () => {
    const root = await toStepThree()
    await click(button(root, t('first-launch.definir')))
    await settle()
    expect(line(root)).toContain(t('general-settings.navigateur-par-defaut-parametres'))
    chosen = true
    await comeBack()
    expect(line(root)).toContain(t('settings.home-lucium-est-par-defaut'))
    expect(line(root)).not.toContain(t('first-launch.definir'))
  })

  it('keeps the way to the Settings written while the choice is not made', async () => {
    const root = await toStepThree()
    await click(button(root, t('first-launch.definir')))
    await settle()
    await comeBack()
    expect(line(root)).toContain(t('general-settings.navigateur-par-defaut-parametres'))
    expect(button(root, t('first-launch.definir'))).toBeTruthy()
  })

  it('logs a question that fails after the button, instead of leaving it unhandled', async () => {
    const root = await toStepThree()
    holder.bridge['defaultBrowser'] = () => Promise.reject(new Error('registry'))
    await click(button(root, t('first-launch.definir')))
    await settle()
    expect(console.warn).toHaveBeenCalledWith('[first-launch] whether Lucium is the default browser could not be read:', expect.any(Error))
  })
})
