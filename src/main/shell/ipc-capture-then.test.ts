// The button pressed under a chosen zone (board B01) goes through the door of the main process to the capture, checked.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { sendFrom } from './ipc-fake.test-support'

const captured = vi.hoisted(() => vi.fn(async (..._given: unknown[]) => undefined))
vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
vi.mock('./capture', async (original) => ({ ...(await original<object>()), captureSelectionOrTell: captured }))
const { registerIpc } = await import('./ipc')

const state = createInitialState({ now: 0, newId: () => 'x' })
const win = { the: 'window' }
registerIpc(fakeBrowser().self as never, { get: () => state, subscribe: () => () => {} } as never, win as never, new Set([1]))
const rect = { x: 1, y: 2, width: 30, height: 40 }

beforeEach(() => captured.mockClear())

describe('what is asked of a chosen zone', () => {
  it.each(['copy', 'annotate', 'save'])('passes « %s » on, with the window of the dialog', (then) => {
    sendFrom(1, Channel.captureRegion, rect, then)
    expect(captured.mock.calls[0]!.slice(3)).toEqual([then, win])
  })

  it('passes nothing it does not know', () => {
    sendFrom(1, Channel.captureRegion, rect, 'delete')
    expect(captured.mock.calls[0]![3]).toBeUndefined()
  })
})
