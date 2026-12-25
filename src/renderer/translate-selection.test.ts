// @vitest-environment happy-dom
// The bubble of « Traduire la sélection »: the pair of languages (board B08), and a copy or a page translation that fails is said.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { TranslateSelection } from './TranslateSelection'

let mounted: Mounted | null = null
const closeOverlay = vi.fn()

function bubble(bridge: Record<string, unknown>): HTMLElement {
  installBridge({ closeOverlay, ...bridge })
  mounted = mount(createElement(TranslateSelection, { anchor: { x: 0, y: 0, width: 1, height: 1 }, text: 'Le phare', from: 'en', to: 'fr' }))
  return mounted.container as HTMLElement
}
const button = (container: HTMLElement, label: string): HTMLButtonElement => [...container.ownerDocument.querySelectorAll<HTMLButtonElement>('.tp-actions button')].find((b) => b.textContent === label)!
const problem = (container: HTMLElement): string => [...container.ownerDocument.querySelectorAll('.tp-problem')].map((node) => node.textContent).join('')

beforeEach(() => {
  setLanguage('fr')
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  closeOverlay.mockClear()
  vi.restoreAllMocks()
})

describe('the bubble of the selection', () => {
  it('names the two languages', () => {
    const container = bubble({})
    expect([...container.ownerDocument.querySelectorAll('.tp-lang')].map((node) => node.textContent)).toEqual(['anglais', 'français'])
  })

  it('says a copy that failed, and does not show it as done', async () => {
    const container = bubble({ writeClipboardText: () => Promise.reject(new Error('no clipboard')) })
    await click(button(container, t('cmd.copier')))
    await settle(() => undefined)
    expect(button(container, t('cmd.copier'))).toBeDefined()
    expect(problem(container)).toBe(t('translate.unavailable'))
  })

  it('says a page that could not be translated, and stays open', async () => {
    const container = bubble({ translate: () => Promise.reject(new Error('no engine')) })
    await click(button(container, t('translate.selection-page')))
    await settle(() => undefined)
    expect(problem(container)).toBe(t('translate.unavailable'))
    expect(closeOverlay).not.toHaveBeenCalled()
  })
})

describe('a selection that was not translated', () => {
  it('says why and offers to try the same selection again', async () => {
    const translate = vi.fn(() => Promise.resolve(null))
    installBridge({ closeOverlay, translate })
    mounted = mount(createElement(TranslateSelection, { anchor: { x: 0, y: 0, width: 1, height: 1 }, error: t('translate.msg-no-language') }))
    const container = mounted.container as HTMLElement
    expect(problem(container)).toContain(t('translate.msg-no-language'))
    await click(button(container, t('templates.reessayer')))
    expect(translate).toHaveBeenCalledWith({ action: 'selection-again' })
  })
})

describe('the way out of each cause', () => {
  const failed = (cause: string | undefined) => {
    const translate = vi.fn(() => Promise.resolve(null))
    installBridge({ closeOverlay, translate, tooltip: () => undefined })
    mounted = mount(createElement(TranslateSelection, { anchor: { x: 0, y: 0, width: 1, height: 1 }, error: 'raison', ...(cause ? { cause: cause as never } : {}) }))
    const container = mounted.container as HTMLElement
    return { translate, container, labels: [...container.ownerDocument.querySelectorAll('.tp-actions button')].map((node) => node.textContent) }
  }

  it('is titled « Traduction impossible », says why and can be closed', async () => {
    const { container } = failed('language')
    expect(container.ownerDocument.querySelector('h2')?.textContent).toBe(t('translate.selection-impossible'))
    await click(container.ownerDocument.querySelector(`[aria-label="${t('translate.close')}"]`)!)
    expect(closeOverlay).toHaveBeenCalled()
  })

  it.each([
    ['language', 'translate.choisir-langue'],
    ['install', 'translate.installer']
  ] as const)('for %s opens the text window on the same selection, or tries again', async (cause, key) => {
    const { translate, container, labels } = failed(cause)
    expect(labels).toEqual([t(key), t('templates.reessayer')])
    await click(button(container, t(key)))
    expect(translate).toHaveBeenCalledWith({ action: 'selection-window' })
  })

  it('offers the whole page, and no useless retry, for a selection too long', () => {
    expect(failed('long').labels).toEqual([t('translate.selection-page')])
  })

  it('only offers to try again for any other failure', () => {
    expect(failed(undefined).labels).toEqual([t('templates.reessayer')])
  })
})

describe('a page the engine says it could not translate', () => {
  it.each([['nothing', null], ['an error', { state: 'error' }]])('is said when the answer is %s, and the bubble stays open', async (_name, answer) => {
    const container = bubble({ translate: () => Promise.resolve(answer) })
    await click(button(container, t('translate.selection-page')))
    await settle(() => undefined)
    expect(problem(container)).toBe(t('translate.unavailable'))
    expect(closeOverlay).not.toHaveBeenCalled()
  })
})
