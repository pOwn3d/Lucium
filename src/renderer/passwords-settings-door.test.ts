// @vitest-environment happy-dom
// The passwords rows of the Settings lead to the vault: a button, not only a sentence naming a menu.

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { PasswordsSettings } from './PasswordsSettings'
import { button, click, installBridge, mount, type Mounted } from './dom.test-support'

const state = createInitialState({ now: 0, newId: () => 'x' })
let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the passwords rows of the Settings', () => {
  it('open the vault', async () => {
    const openOverlay = vi.fn()
    installBridge({ openOverlay })
    const snapshot = { state: { ...state, settings: { ...state.settings, passwordManager: true } }, platform: 'darwin' } as unknown as UiSnapshot
    mounted = mount(createElement(PasswordsSettings, { snapshot, update: () => undefined }))
    await click(button(mounted.container, t('passwords-settings.ouvrir-le-coffre')))
    expect(openOverlay).toHaveBeenCalledWith({ panel: 'passwords' })
  })
})
