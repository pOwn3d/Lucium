// @vitest-environment happy-dom
// Settings › Interface: the sites that keep their own font, added, refused and removed, as they are drawn in the page of the settings.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UiSnapshot } from '@shared/ipc'
import { setLanguage, t } from '@shared/i18n'
import { defaultSettings, type Settings } from '@shared/model'
import { InterfaceSettings } from './GeneralSettings'
import { button, click, installBridge, mount, type, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null

beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

function pane(settings: Partial<Settings> = {}) {
  installBridge({})
  const update = vi.fn()
  const snapshot = { state: { settings: { ...defaultSettings(), ...settings }, profiles: [], spaces: [] } } as unknown as UiSnapshot
  mounted = mount(createElement(InterfaceSettings, { snapshot, update }))
  const field = mounted.container.querySelector<HTMLInputElement>(`input[aria-label="${t('settings.sites-qui-gardent-leur-police')}"]`)!
  return { container: mounted.container, field, update }
}

describe('the sites that keep their own font', () => {
  it('adds the host of what is typed to the list', async () => {
    const { container, field, update } = pane({ pageFontExceptions: ['one.test'] })
    type(field, 'https://Two.test/page')
    await click(button(container, t('settings.ajouter-le-site')))
    expect(update).toHaveBeenCalledExactlyOnceWith({ pageFontExceptions: ['one.test', 'two.test'] })
    expect(field.value).toBe('')
  })

  it('refuses what is not a site, says so, and keeps what was typed', async () => {
    const { container, field, update } = pane()
    type(field, 'not a site')
    await click(button(container, t('settings.ajouter-le-site')))
    expect(update).not.toHaveBeenCalled()
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(field.value).toBe('not a site')
    expect(container.textContent).toContain(t('settings.adresse-de-site-non-reconnue'))
  })

  it('takes a site off the list', async () => {
    const { container, update } = pane({ pageFontExceptions: ['one.test', 'two.test'] })
    await click(container.querySelector(`button[aria-label="${t('settings.retirer-le-site', { host: 'one.test' })}"]`)!)
    expect(update).toHaveBeenCalledExactlyOnceWith({ pageFontExceptions: ['two.test'] })
  })
})
