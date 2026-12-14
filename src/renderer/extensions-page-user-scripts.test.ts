// @vitest-environment happy-dom
// The switch « Autoriser les scripts utilisateur » in the details of an extension (ExtensionsPage.tsx): there only for an extension that asks for userScripts,
// off until the person switches it on, with what it risks written under it.

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { describeManifest, type ExtensionDetail } from '@shared/extension-page'
import { setLanguage } from '@shared/i18n'
import type { ExtensionInfo } from '@shared/ipc'
import type { ProfileOverrides } from '@shared/profiles'
import { createInitialState } from '@shared/sidebar'
import { DetailRows } from './ExtensionsPage'
import { click, installBridge, mount, type Mounted } from './dom.test-support'

const EXT = 'a'.repeat(32)
const info: ExtensionInfo = { id: EXT, name: 'Monkey', version: '1.0.0', profileId: 'default', source: 'store', enabled: true }

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  setLanguage('fr')
})

function details(permissions: string[], allowed = false) {
  setLanguage('fr')
  const act = vi.fn(async () => ({ ok: true }))
  installBridge({})
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const profiles: ProfileOverrides = allowed ? { default: { userScriptExtensions: [EXT] } } : {}
  const settings = { ...state.settings, profiles }
  const detail: ExtensionDetail = { profileId: 'default', id: EXT, path: '/x', facts: describeManifest({ manifest_version: 3, permissions }), workerRunning: false }
  mounted = mount(createElement(DetailRows, { row: { info, detail, state: 'enabled', errors: 0, warnings: 0 }, copies: [info], settings, dev: false, busy: false, act, onCopy: () => undefined, onGone: () => undefined }))
  return { act, field: mounted.container.querySelector<HTMLInputElement>('input[aria-label*="scripts utilisateur"]'), text: mounted.container.textContent ?? '' }
}

describe('the switch of the user scripts', () => {
  it('is there, off, with the risk said, for an extension that asks for userScripts only', () => {
    const { field, text } = details(['userScripts'])
    expect(field?.checked).toBe(false)
    expect(field?.getAttribute('role')).toBe('switch')
    expect(text).toContain('mots de passe compris')
    expect(text).toContain('Jamais en navigation privée')
    mounted?.unmount()
    expect(details(['tabs']).field).toBeNull()
  })

  it('asks the main process for this extension in this profile', async () => {
    const off = details(['userScripts'])
    await click(off.field!)
    expect(off.act).toHaveBeenCalledExactlyOnceWith({ op: 'set-user-scripts', profileId: 'default', extensionId: EXT, allowed: true })
    mounted?.unmount()
    const on = details(['userScripts'], true)
    expect(on.field?.checked).toBe(true)
    await click(on.field!)
    expect(on.act).toHaveBeenCalledExactlyOnceWith({ op: 'set-user-scripts', profileId: 'default', extensionId: EXT, allowed: false })
  })
})
