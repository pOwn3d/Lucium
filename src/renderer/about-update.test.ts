// @vitest-environment happy-dom
// The pill of the updates in the About window (board B14): said only from what this run knows, with « Redémarrer » when one waits.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AboutUpdateState } from '@shared/about'
import { setLanguage } from '@shared/i18n'
import { click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { AboutWindow } from './AboutWindow'

let mounted: Mounted | null = null
const restart = vi.fn()

async function shown(state: AboutUpdateState): Promise<HTMLElement> {
  installBridge({ aboutVersion: async () => '1.1.22', aboutEngine: async () => ({ chromium: '156', electron: '45', platform: 'macOS', mac: 'apple' }), aboutUpdateState: async () => state, aboutRestartUpdate: restart })
  mounted = mount(createElement(AboutWindow))
  await settle(() => undefined)
  return mounted.container as HTMLElement
}

beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
  restart.mockClear()
})

describe('the updates in the About window', () => {
  it('names the processor after the version', async () => {
    expect((await shown(null)).querySelector('.about-ver')!.textContent).toContain('Version 1.1.22 · Mac à puce Apple')
  })

  it('promises nothing when this run knows nothing', async () => {
    const container = await shown(null)
    expect(container.querySelector('.about-state')!.textContent).toBe('Mises à jour')
    expect(container.querySelector('[data-action="check"]')!.textContent).toBe('Vérifier')
  })

  it('says up to date, when it looked and that it did by itself, and offers no restart', async () => {
    const container = await shown({ kind: 'current', checkedAt: Date.now(), automatic: true })
    expect(container.querySelector('.about-state')!.textContent).toBe('Lucium est à jour')
    expect(container.querySelector('.about-card-text span')!.textContent).toMatch(/^Vérifié aujourd’hui à \d\d:\d\d · automatiquement$/)
    expect(container.querySelector('[data-action="restart"]')).toBeNull()
  })

  it('names the update that waits and restarts on the press', async () => {
    const container = await shown({ kind: 'ready', version: '1.1.23' })
    expect(container.querySelector('.about-state')!.textContent).toBe('Mise à jour 1.1.23 prête')
    await click(container.querySelector<HTMLButtonElement>('[data-action="restart"]')!)
    expect(restart).toHaveBeenCalledOnce()
  })
})
