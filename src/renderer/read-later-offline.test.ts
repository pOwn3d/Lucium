// @vitest-environment happy-dom
// « Lire plus tard » and its offline copies in the panel: the button of the entries that have one, and the frame that shows it.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, asked: [] as unknown[] }))
vi.mock('./api', () => ({
  api: () => ({
    dispatch: () => Promise.resolve(),
    closeOverlay: () => undefined,
    offlineCopy: (request: { kind: string }) => {
      holder.asked.push(request)
      return Promise.resolve(request.kind === 'list' ? { ok: true, ids: ['a'] } : { ok: true, document: '<p>the words</p>' })
    }
  }),
  useSnapshot: () => holder.snapshot
}))

import { ReadLater } from './ReadLater'

let mounted: Mounted | null = null
async function panel(offline: boolean): Promise<HTMLElement> {
  const initial = createInitialState({ now: 1, newId: () => 'id' })
  const state: SidebarState = {
    ...initial,
    settings: { ...initial.settings, readLaterOfflineCopy: offline },
    readLater: ['a', 'b'].map((id) => ({ id, url: `https://exemple.fr/${id}`, title: `Page ${id}`, savedAt: 1 }))
  }
  holder.snapshot = { state, runtime: { tabs: {} }, extensions: [], platform: 'darwin' }
  mounted = mount(createElement(ReadLater))
  await act(async () => undefined)
  return mounted.container
}

beforeEach(() => {
  setLanguage('fr')
  holder.asked = []
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the offline copies in « Lire plus tard »', () => {
  it('offers to read the entries that have a copy, and shows it in a frame that can run and reach nothing', async () => {
    const container = await panel(true)
    // Only the chosen row shows its actions; the entry without a copy does not offer one.
    await click(container.querySelector('[data-id="b"] .lu-row-main')!)
    expect(container.querySelector('[data-id="b"] [data-action="open"]')).not.toBeNull()
    expect(container.querySelector('[data-id="b"] [data-action="read-offline"]')).toBeNull()
    await click(container.querySelector('[data-id="a"] .lu-row-main')!)
    await click(container.querySelector<HTMLButtonElement>('[data-id="a"] [data-action="read-offline"]')!)
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('sandbox')).toBe('')
    expect(frame.getAttribute('srcdoc')).toBe('<p>the words</p>')
    await click(container.querySelector<HTMLButtonElement>('[data-action="back"]')!)
    expect(container.querySelector('iframe')).toBeNull()
    expect(container.querySelectorAll('.readlater-row')).toHaveLength(2)
  })

  it('asks nothing and offers nothing with the setting off', async () => {
    const container = await panel(false)
    expect(holder.asked).toEqual([])
    await click(container.querySelector('[data-id="a"] .lu-row-main')!)
    expect(container.querySelector('[data-action="read-offline"]')).toBeNull()
  })
})
