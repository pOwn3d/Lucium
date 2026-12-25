// @vitest-environment happy-dom
// The window « Traduire du texte… » and the panel of a picture: the install of a pair asks for the whole pair, the replace button exists only for a field,
// and the panel says when there is no text.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { TranslateImagePanel } from './TranslateImagePanel'
import { TranslateTextWindow } from './TranslateTextWindow'
import { commandCandidates } from './translate-text.test-support'

let mounted: Mounted | null = null
const closeOverlay = vi.fn()

beforeEach(() => {
  setLanguage('fr')
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  closeOverlay.mockClear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const missing = { ok: false, message: 'm', missing: [['de', 'en'], ['en', 'fr']] }
const buttons = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>('button')]
const button = (label: string): HTMLButtonElement | undefined => buttons().find((b) => b.textContent === label)

async function textWindow(context: { source: string; canReplace: boolean }, answer: unknown = missing) {
  const asked: Array<Record<string, unknown>> = []
  vi.useFakeTimers()
  installBridge({
    closeOverlay,
    translateText: async (request: Record<string, unknown>) => {
      asked.push(request)
      if (request.action === 'context') return { ...context, target: 'fr', pinned: false }
      return request.action === 'text' ? answer : { ok: true }
    }
  })
  mounted = mount(createElement(TranslateTextWindow))
  await settle(() => undefined)
  await settle(() => void vi.advanceTimersByTime(400))
  await settle(() => undefined)
  return asked
}

describe('the window « Traduire du texte… »', () => {
  it('translates after the last key stroke, and installs the whole pair when a half is missing on each side', async () => {
    const asked = await textWindow({ source: 'Hallo', canReplace: false })
    expect(asked).toContainEqual({ action: 'text', text: 'Hallo', from: 'auto', to: 'fr' })
    await click(button(t('translate.text-install'))!)
    expect(asked).toContainEqual({ action: 'install', from: 'de', to: 'fr' })
  })

  it('offers to replace only for a selection of a field', async () => {
    const done = { ok: true, from: 'en', to: 'fr', text: 'Bonjour' }
    await textWindow({ source: 'Hello', canReplace: false }, done)
    expect(button(t('translate.text-replace'))).toBeUndefined()
    mounted!.unmount()
    const asked = await textWindow({ source: 'Hello', canReplace: true }, done)
    await click(button(t('translate.text-replace'))!)
    expect(asked).toContainEqual({ action: 'replace', text: 'Bonjour' })
  })
})

describe('the panel of a picture', () => {
  it('says there is no text, and offers another zone', async () => {
    const asked: unknown[] = []
    installBridge({
      closeOverlay,
      translateText: async (request: { action: string }) => {
        asked.push(request)
        return request.action === 'image' ? { state: 'empty', message: '', recognized: '', translation: null, target: 'fr', overlaid: false } : { ok: true }
      }
    })
    mounted = mount(createElement(TranslateImagePanel))
    await settle(() => undefined)
    expect(document.body.textContent).toContain(t('translate.image-empty-body'))
    await click(button(t('translate.image-another'))!)
    expect(asked).toContainEqual({ action: 'another-zone' })
  })
})

describe('the lines of the command bar', () => {
  it('offers the typed text while the translation is on, and a zone only where the system reads pictures', () => {
    expect(commandCandidates(false, 'darwin')).toEqual([])
    expect(commandCandidates(true, 'darwin')).toEqual(['translate-text', 'translate-zone'])
    expect(commandCandidates(true, 'linux')).toEqual(['translate-text', 'translate-zone'])
  })
})
