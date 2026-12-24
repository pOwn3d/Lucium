// @vitest-environment happy-dom
// The popover of the puzzle button of a mini window or a web application, and the confirmation asked before an extension is offered in web applications.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LittleState, UiSnapshot } from '@shared/ipc'
import { defaultSettings } from '@shared/model'
import { setLanguage, t } from '@shared/i18n'
import { click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { ExtensionsOfWindow } from './PlaceExtensions'
import { ExtensionRows } from './ExtensionSettings'

const A = 'a'.repeat(32)
let mounted: Mounted | null = null

beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the popover of the extensions of a window', () => {
  it('lists each extension with its state on the site and asks for the one clicked', async () => {
    let push: (state: LittleState) => void = () => {}
    const littleAction = vi.fn()
    installBridge({ littleAction, onLittleState: (listener: typeof push) => ((push = listener), () => undefined) })
    mounted = mount(createElement(ExtensionsOfWindow, { id: 'little-1' }))
    expect(littleAction).toHaveBeenCalledWith('little-1', 'extensions-ready')
    await settle(() => push({ extensionMenu: [{ id: A, name: 'Coffre', active: false }] } as LittleState))
    const row = mounted.container.querySelector('li button')!
    expect(row.textContent).toContain('Coffre')
    expect(row.textContent).toContain(t('extplaces.inactive'))
    await click(row)
    expect(littleAction).toHaveBeenCalledWith('little-1', `extension-open:${A}`)
  })
})

describe('offering an extension in web applications', () => {
  it('writes nothing before the confirmation', async () => {
    installBridge({})
    const update = vi.fn()
    const snapshot = { state: { settings: defaultSettings(), profiles: [], spaces: [] }, extensions: [{ id: A, name: 'Coffre', version: '1', profileId: 'default', source: 'unpacked', enabled: true }] } as unknown as UiSnapshot
    mounted = mount(createElement(ExtensionRows, { snapshot, update }))
    const box = mounted.container.querySelector(`input[aria-label="${t('extplaces.named', { place: t('extplaces.app'), name: 'Coffre' })}"]`)!
    await click(box)
    expect(update).not.toHaveBeenCalled()
    await click(document.querySelector('[data-action="cancel"]')!)
    expect(update).not.toHaveBeenCalled()
    await click(box)
    await click(document.querySelector('[data-action="confirm"]')!)
    expect(update).toHaveBeenCalledExactlyOnceWith({ extensionPlaces: { [A]: ['app'] } })
  })
})
