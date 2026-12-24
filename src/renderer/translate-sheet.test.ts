// @vitest-environment happy-dom
// « Traduire cette page » as the sheet of 300 px of the handoff (§ 13), mounted in a document with the view the main process would answer: the two menus,
// the language recognised, « Annuler » and « Traduire »; when the system lacks the pair, a warning banner and « Ouvrir Réglages Système » as the main button,
// the other engine (Bergamot) folded below. What the panel computes (the pair, its note) is in translate-panel.test.ts.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { TranslateRequest, TranslateView } from '@shared/translate-local'
import { button, click, mount, settle, type Mounted } from './dom.test-support'

const bridge = vi.hoisted(() => ({ translate: null as unknown as (request: unknown) => Promise<unknown>, closeOverlay: null as unknown as () => void }))
vi.mock('./api', () => ({ api: () => bridge, useSnapshot: () => null }))

import { TranslatePanel } from './TranslatePanel'

const VIEW: TranslateView = {
  enabled: true,
  readOnly: false,
  page: { host: 'exemple.org', detection: { language: 'fr', source: 'text', confidence: 1 } },
  target: 'en',
  proposed: { from: 'fr', to: 'en' },
  packs: [],
  engines: ['bergamot', 'glossary'],
  ready: [],
  route: null,
  state: 'idle',
  message: '',
  offer: null,
  folder: { path: '/tmp/lucium-models', isDefault: true },
  lookupUrl: null,
  system: { kind: 'macos', status: 'installed', settingsLink: true },
  using: ['system']
}

let asked: TranslateRequest[]
let closed: number
let mounted: Mounted | null = null

async function panel(view: TranslateView): Promise<HTMLElement> {
  bridge.translate = async (request) => {
    asked.push(request as TranslateRequest)
    return view
  }
  mounted = mount(createElement(TranslatePanel))
  await settle()
  return mounted.container
}

beforeEach(() => {
  setLanguage('fr')
  asked = []
  closed = 0
  bridge.closeOverlay = () => void closed++
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the sheet « Traduire cette page »', () => {
  it('is a sheet of 300 px with two menus, the language recognised, « Annuler » and « Traduire » as the main button', async () => {
    const container = await panel(VIEW)
    expect(container.querySelector('[role="dialog"][aria-modal="true"][data-width="300"]')).not.toBeNull()
    expect(container.querySelector('h2')?.textContent).toBe(t('translate.title'))
    // The two menus are drop-downs (ui/Select.tsx): each button keeps the id its label points to, and is named by that label.
    for (const [id, language] of [['translate-from', 'fr'], ['translate-to', 'en']] as const) {
      const menu = container.querySelector<HTMLButtonElement>(`[role="combobox"]#${id}`)!
      expect(menu.getAttribute('data-value')).toBe(language)
      expect(container.querySelector(`#${menu.getAttribute('aria-labelledby')}`)?.getAttribute('for')).toBe(id)
    }
    expect(container.textContent).toContain(t('translate.detected', { language: 'français' }))
    expect(button(container, t('translate.translate')).className).toContain('primary')
    expect(button(container, t('confirm-box.annuler')).className).not.toContain('primary')
    expect(container.querySelector('.lu-banner')).toBeNull()
    expect(container.querySelectorAll('.lu-btn.primary')).toHaveLength(1)
  })

  it('asks the main process to translate the pair shown, and « Annuler » closes it', async () => {
    const container = await panel(VIEW)
    await click(button(container, t('translate.translate')))
    expect(asked).toContainEqual({ action: 'run', from: 'fr', to: 'en' })
    await click(button(container, t('confirm-box.annuler')))
    expect(closed).toBe(1)
  })

  it('translates into the language chosen in the drop-down of the target', async () => {
    const container = await panel(VIEW)
    const menu = container.querySelector<HTMLButtonElement>('#translate-to')!
    await click(menu)
    await click(container.ownerDocument.getElementById(menu.getAttribute('aria-controls')!)!.querySelector<HTMLElement>('[role="option"][data-value="de"]')!)
    expect(menu.getAttribute('data-value')).toBe('de')
    await click(button(container, t('translate.translate')))
    expect(asked).toContainEqual({ action: 'run', from: 'fr', to: 'de' })
  })

  it('says why and offers the settings of the system as the main button when the system lacks the pair, « Traduire » staying a secondary one', async () => {
    const container = await panel({ ...VIEW, system: { kind: 'macos', status: 'supported', settingsLink: true }, using: [] })
    expect(container.querySelector('.lu-banner.attention')?.textContent).toBe(t('translate.system-not-installed'))
    const open = button(container, t('translate.system-open-settings'))
    expect(open.className).toContain('primary')
    expect(button(container, t('translate.translate')).className).not.toContain('primary')
    expect(container.querySelectorAll('.lu-btn.primary')).toHaveLength(1)
    await click(open)
    expect(asked).toContainEqual({ action: 'system-settings' })
  })

  it('folds the language models, and keeps every one of their actions', async () => {
    const container = await panel({ ...VIEW, route: { ok: false, missing: [['fr', 'en']] }, using: [] })
    const more = container.querySelector('details.tr-more')!
    expect(more.hasAttribute('open')).toBe(false)
    expect(more.querySelector('summary')?.textContent).toBe(t('translate.autre-moteur'))
    expect(more.textContent).toContain(t('translate.lookup', { from: 'français', to: 'anglais' }))
    expect(more.textContent).toContain(t('translate.folder-choose'))
  })

  it('says in one sentence where the page is translated, names no engine, and gives the focus to « Traduire »', async () => {
    const container = await panel({ ...VIEW, using: ['bergamot'], system: { kind: 'macos', status: 'unavailable', settingsLink: false } })
    expect(container.textContent).toContain(t('translate.image-footer'))
    expect(container.textContent).not.toMatch(/macOS 26|Bergamot|glossaire/i)
    expect(container.querySelector('.lu-banner')).toBeNull()
    expect(document.activeElement).toBe(button(container, t('translate.translate')))
  })

  it('is written in the language of the interface', async () => {
    setLanguage('en')
    const container = await panel(VIEW)
    expect(container.textContent).toContain('Translate')
    expect(container.textContent).toContain('Language models')
    expect(container.textContent).not.toMatch(/Traduire|Annuler|Modèles de langue/)
  })
})

describe('a model that came with the application', () => {
  it('is said as such and cannot be removed; one of the person can', async () => {
    const pack = { from: 'fr', to: 'en', engine: 'bergamot' as const, version: '3.0', bytes: 1000, verified: false }
    const shipped = await panel({ ...VIEW, ready: ['bergamot'], packs: [{ ...pack, folder: 'bundled/fr-en', bundled: true }] })
    expect(shipped.querySelector('.translate-packs')?.textContent).toContain(t('translate.bundled'))
    expect(shipped.querySelector('[data-action="remove"]')).toBeNull()
    mounted!.unmount()
    const own = await panel({ ...VIEW, ready: ['bergamot'], packs: [{ ...pack, folder: 'fr-en' }] })
    expect(own.querySelector('[data-action="remove"]')).not.toBeNull()
  })
})
