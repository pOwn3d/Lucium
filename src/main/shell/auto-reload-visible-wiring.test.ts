// « Seulement si l’onglet est visible » (board B10): the menu sets it, and the window says which tabs are on screen.

import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { TabItem } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({} as Record<string | symbol, unknown>, { get: (target, prop) => (prop in target ? target[prop] : {}) }))
const { Browser } = await import('./browser')
const { autoReloadMenuItem } = await import('./auto-reload-menu')

const tab = { id: 't1', url: 'https://a.example/', autoReload: { seconds: 30 } } as TabItem

describe('the box of the tab menu', () => {
  it.each([false, true])('turns « only if visible » from %s to the other, keeping the interval', (visibleOnly) => {
    const dispatch = vi.fn()
    const item = autoReloadMenuItem({ ...tab, autoReload: { seconds: 30, ...(visibleOnly ? { visibleOnly: true as const } : {}) } }, { dispatch } as never)
    const box = (item.submenu as Array<{ label?: string; click?: () => void }>).find((one) => one.label === t('auto-reload.seulement-si-visible'))!
    box.click!()
    expect(dispatch).toHaveBeenCalledWith({ type: 'tab/auto-reload', id: 't1', seconds: 30, visibleOnly: !visibleOnly })
  })
})

describe('the tabs handed to the automatic reload', () => {
  it.each([false, true])('say whether they are on screen (%s)', (shown) => {
    const fake = fakeBrowser({ store: { get: () => ({ tabs: [tab] }) }, pages: new Map([['t1', { reload: () => undefined }]]), frozen: new Set(), runtime: { tabs: {} }, isShown: () => shown })
    const targets = methodsOf(Browser.prototype)['autoReloadTargets']!.call(fake.self) as Array<{ shown?: boolean }>
    expect(targets.map((one) => one.shown)).toEqual([shown])
  })
})
