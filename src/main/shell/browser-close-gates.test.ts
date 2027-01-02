import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

// A window that closes gives the gates of the error pages back to the window that stays: otherwise the engine keeps the closed window in memory and goes on
// answering with its settings. The real closing path (`stop`) runs on a stand-in (browser-fake.test-support.ts).
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../blocking', () => ({ blockingService: () => ({ configure: vi.fn(), verdict: vi.fn() }) }))
// The lists of safe browsing are read from disk by the real module; the gate only needs to exist here.
vi.mock('../safe-lists', () => ({ safeLists: vi.fn(), releaseSafeLists: vi.fn(), safeVerdictOf: vi.fn(), allowSafeHost: vi.fn() }))
const { Browser } = await import('./browser')
const { safeGate } = await import('../engine/safe-gate')
const { focusGate } = await import('../engine/focus-gate')
const shell = methodsOf(Browser.prototype)

/** A window with safe browsing and the focus mode on, which has given its two gates to the engine. */
function openWindow() {
  const state = {
    ...createInitialState({ now: 0, newId: () => 'x' }),
    settings: { ...defaultSettings(), safeBrowsing: true, focusMode: true, focusSites: ['news.example.com'] }
  }
  const answers = ['scopeGuards', 'pages', 'permissionAnswers', 'authAnswers', 'certificateAnswers', 'reviewAnswers', 'dialogAnswers', 'leaveAnswers', 'passphraseAnswers']
  const fake = fakeBrowser({
    ...Object.fromEntries(answers.map((name) => [name, new Map()])),
    store: { get: () => state },
    floatTimer: null,
    splitDrag: null,
    tabDragExpiry: null,
    dialogQueue: [],
    releaseGates: () => shell['releaseGates']!.call(fake.self)
  })
  shell['configureSafeBrowsing']!.call(fake.self)
  shell['configureFocus']!.call(fake.self)
  return { fake, safe: safeGate.get(), focus: focusGate.get() }
}

beforeEach(() => {
  safeGate.set(null)
  focusGate.set(null)
})

describe('a window that closes', () => {
  it('gives the safe browsing and focus gates back to the window that stays', () => {
    const staying = openWindow()
    const closing = openWindow()
    expect(safeGate.get()).toBe(closing.safe)
    expect(focusGate.get()).toBe(closing.focus)

    shell['stop']!.call(closing.fake.self)

    expect(safeGate.get()).toBe(staying.safe)
    expect(focusGate.get()).toBe(staying.focus)
  })
})
