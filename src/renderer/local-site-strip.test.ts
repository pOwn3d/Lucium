// @vitest-environment happy-dom
// The strip of a local site: the whole address, four named buttons, and erasing only on a second press.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { installBridge, mount, type Mounted } from './dom.test-support'
import { LocalSiteStrip } from './LocalSiteStrip'

let mounted: Mounted | null = null
let localSiteAction: ReturnType<typeof vi.fn>

const named = (key: Parameters<typeof t>[0]): HTMLButtonElement => mounted!.container.querySelector<HTMLButtonElement>(`button[aria-label="${t(key)}"]`)!
const erase = (): HTMLButtonElement => mounted!.container.querySelectorAll('button')[2]!
const press = (element: HTMLElement): void => act(() => element.click())

beforeEach(() => {
  setLanguage('fr')
  localSiteAction = vi.fn()
  installBridge({ localSiteAction })
  mounted = mount(createElement(LocalSiteStrip, { tabId: 'tab-1', url: 'http://admin:hunter2@localhost:3000/app?x=1' }))
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the strip of a local site', () => {
  it('writes the whole address with its port, and never the password typed in it', () => {
    expect(mounted!.container.querySelector('.ls-address')!.textContent).toBe('http://localhost:3000/app?x=1')
    expect(mounted!.container.innerHTML).not.toContain('hunter2')
  })

  it('says « Site local · » before the address, and draws its buttons with the icons of the new family (code, reload, trash, copy)', () => {
    expect(mounted!.container.querySelector('.ls-label')!.textContent).toBe('Site local ·')
    expect(mounted!.container.querySelector('.local-strip')!.classList.contains('lu')).toBe(true)
    for (const button of mounted!.container.querySelectorAll('button')) expect(button.querySelector('.lu-icon svg'), button.getAttribute('aria-label') ?? '').not.toBeNull()
  })

  it('names the erasing button for what it does: the cache and the data of the site', () => {
    expect(named('local-site.vider-le-cache-et-les-donnees-du-site')).toBe(erase())
  })

  it('names its four buttons and sends each one with the tab it is under', () => {
    expect(mounted!.container.querySelectorAll('button')).toHaveLength(4)
    press(named('local-site.outils-de-developpement'))
    press(named('local-site.recharger-sans-le-cache'))
    press(named('local-site.copier-l-adresse'))
    expect(localSiteAction.mock.calls).toEqual([['tab-1', 'dev-tools'], ['tab-1', 'reload'], ['tab-1', 'copy-address']])
  })

  it('asks before erasing: the first press only asks, the second one erases', () => {
    press(erase())
    expect(localSiteAction).not.toHaveBeenCalled()
    expect(erase().textContent).toBe(t('local-site.effacer-question'))
    press(erase())
    expect(localSiteAction.mock.calls).toEqual([['tab-1', 'clear-data']])
  })

  it('takes the question back on Escape and when the focus leaves', () => {
    press(erase())
    act(() => void erase().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    press(erase())
    act(() => {
      erase().focus()
      erase().blur()
    })
    press(erase())
    expect(localSiteAction).not.toHaveBeenCalled()
  })
})
