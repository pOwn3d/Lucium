// @vitest-environment happy-dom
// « Traduire cette page » as the sheet of 300 px of the handoff (§ 13), mounted in a document with the view the main process would answer: the two menus,
// the language recognised, « Annuler » and « Traduire »; when the system lacks the pair, a warning banner and « Ouvrir Réglages Système » as the main button,
// the other engine (Bergamot) folded below. What the panel computes (the pair, its note) is in translate-panel.test.ts.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import type { TranslateRequest, TranslateView } from '@shared/translate-local'
import { button, click, mount, settle, type Mounted } from './dom.test-support'

const bridge = vi.hoisted(() => ({ translate: null as unknown as (request: unknown) => Promise<unknown>, closeOverlay: null as unknown as () => void, snapshot: null as unknown, tooltip: () => undefined }))
vi.mock('./api', () => ({ api: () => bridge, useSnapshot: () => bridge.snapshot }))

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
  bridge.snapshot = null
  bridge.closeOverlay = () => void closed++
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the sheet « Traduire cette page »', () => {
  it('is a sheet of 340 px with « De » and « Vers » on one line, the language recognised marked, and « Traduire » as the main button', async () => {
    const container = await panel(VIEW)
    expect(container.querySelector('[role="dialog"][aria-modal="true"][data-width="340"]')).not.toBeNull()
    expect(container.querySelector('h2')?.textContent).toBe(t('translate.title'))
    // The two menus are drop-downs (ui/Select.tsx): each button keeps the id its label points to, and is named by that label.
    for (const [id, language] of [['translate-from', 'fr'], ['translate-to', 'en']] as const) {
      const menu = container.querySelector<HTMLButtonElement>(`[role="combobox"]#${id}`)!
      expect(menu.getAttribute('data-value')).toBe(language)
      expect(container.querySelector(`#${menu.getAttribute('aria-labelledby')}`)?.getAttribute('for')).toBe(id)
    }
    expect(container.querySelector('#translate-from')!.textContent).toContain(t('translate.reconnue', { language: 'français' }))
    expect(container.querySelector('.tr-pair')!.querySelectorAll('[role="combobox"]')).toHaveLength(2)
    expect(button(container, t('translate.translate')).className).toContain('primary')
    expect(container.querySelector('.lu-banner')).toBeNull()
    expect(container.querySelectorAll('.lu-btn.primary')).toHaveLength(1)
  })

  it('asks the main process to translate the pair shown, and the cross closes it', async () => {
    const container = await panel(VIEW)
    await click(button(container, t('translate.translate')))
    expect(asked).toContainEqual({ action: 'run', from: 'fr', to: 'en' })
    await click(container.querySelector(`[aria-label="${t('translate.close')}"]`)!)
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

  it('keeps the language models behind the settings button, with every one of their actions', async () => {
    const container = await panel({ ...VIEW, route: { ok: false, missing: [['fr', 'en']] }, using: [] })
    expect(container.querySelector<HTMLElement>('.tr-more')!.hidden).toBe(true)
    await click(container.querySelector(`[aria-label="${t('translate.autre-moteur')}"]`)!)
    const more = container.querySelector<HTMLElement>('.tr-more')!
    expect(more.hidden).toBe(false)
    expect(more.textContent).toContain(t('translate.lookup', { from: 'français', to: 'anglais' }))
    expect(more.textContent).toContain(t('translate.folder-choose'))
  })

  it('names the engine and says nothing is sent, with no banner when an engine can do it, and gives the focus to « Traduire »', async () => {
    const container = await panel({ ...VIEW, using: ['bergamot'], system: { kind: 'macos', status: 'supported', settingsLink: true } })
    expect(container.textContent).toContain(t('translate.statut-bergamot'))
    expect(container.querySelector('.lu-banner')).toBeNull()
    expect(document.activeElement).toBe(button(container, t('translate.translate')))
  })

  it('offers « Toujours traduire <langue> » and « Ne jamais traduire ce site », asked of the main process', async () => {
    bridge.snapshot = { state: { settings: { translateAlways: [], translateNeverSites: [] }, spaces: [{ id: 's' }], activeSpaceId: 's', tabs: [{ id: 't', spaceId: 's', url: 'https://exemple.org/a' }], activeTabBySpace: { s: 't' } } }
    const container = await panel(VIEW)
    // Read again after each click: the footer is redrawn while a request is under way.
    const box = (index: number): HTMLInputElement => container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[index]!
    await click(box(0))
    await settle()
    await click(box(1))
    expect(asked).toContainEqual({ action: 'always', language: 'fr', on: true })
    expect(asked).toContainEqual({ action: 'never-site', on: true })
  })

  it('is written in the language of the interface', async () => {
    setLanguage('en')
    const container = await panel(VIEW)
    expect(container.textContent).toContain('Translate')
    expect(container.querySelector('[aria-label="Language models"]')).not.toBeNull()
    expect(container.textContent).not.toMatch(/Traduire|Annuler|Modèles de langue/)
  })
})

describe('a model that came with the application', () => {
  it('is said as such and cannot be removed; one of the person can', async () => {
    const pack = { from: 'fr', to: 'en', engine: 'bergamot' as const, version: '3.0', bytes: 1000, verified: false }
    const shipped = await panel({ ...VIEW, ready: ['bergamot'], packs: [{ ...pack, folder: 'bundled/fr-en', bundled: true }] })
    await click(shipped.querySelector(`[aria-label="${t('translate.autre-moteur')}"]`)!)
    expect(shipped.querySelector('.translate-packs')?.textContent).toContain(t('translate.bundled'))
    expect(shipped.querySelector('[data-action="remove"]')).toBeNull()
    mounted!.unmount()
    const own = await panel({ ...VIEW, ready: ['bergamot'], packs: [{ ...pack, folder: 'fr-en' }] })
    await click(own.querySelector(`[aria-label="${t('translate.autre-moteur')}"]`)!)
    expect(own.querySelector('[data-action="remove"]')).not.toBeNull()
  })
})

describe('a request that fails', () => {
  const failing = async (translateLocal: boolean): Promise<HTMLElement> => {
    const state = createInitialState({ now: 1, newId: () => 'id' })
    bridge.snapshot = { state: { ...state, settings: { ...state.settings, translateLocal } }, runtime: { tabs: {} } }
    bridge.translate = async (request) => (asked.push(request as TranslateRequest), null)
    mounted = mount(createElement(TranslatePanel))
    await settle()
    return mounted.container
  }

  it('says the translation is off, and opens the page of Settings that switches it on', async () => {
    const opened: unknown[] = []
    ;(bridge as unknown as { openOverlay: (request: unknown) => void }).openOverlay = (request) => void opened.push(request)
    const root = await failing(false)
    expect(root.textContent).toContain(t('translate.desactivee'))
    await click(button(root, t('translate.ouvrir-les-reglages')))
    expect(opened).toEqual([{ panel: 'settings', pane: 'tools' }])
  })

  it('says there was no answer while it is on, and asks again', async () => {
    const root = await failing(true)
    expect(root.textContent).toContain(t('translate.unavailable'))
    expect(root.textContent).not.toContain(t('translate.desactivee'))
    const before = asked.length
    await click(button(root, t('templates.reessayer')))
    expect(asked.length).toBe(before + 1)
  })
})
