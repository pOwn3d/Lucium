import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SHORTCUT_CONFIRM_MS, SHORTCUT_REPLY_TTL_MS } from '@shared/shortcuts'
import { Shortcuts, type ShortcutsHost } from './shortcuts'

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const NAME = `app.lucium.browser.shortcuts.${ID}`
const request = (rest: string): string => `lucium://shortcut?reply=${ID}&${rest}`
const GIVEN = [{ title: 'Private words', url: 'https://a.example/?token=abc' }]
const TABS = [{ id: 't1', ...GIVEN[0]! }]

let on: boolean
let lock: boolean
const written: { name: string; value: unknown }[] = []
const host = {
  enabled: vi.fn(() => on),
  locked: vi.fn(() => lock),
  openTab: vi.fn(),
  newTab: vi.fn(),
  tabs: vi.fn(() => TABS),
  spaces: () => [{ id: 's1', name: 'Perso' }, { id: 's2', name: 'Travail' }],
  showSpace: vi.fn(),
  confirm: vi.fn<ShortcutsHost['confirm']>(),
  write: vi.fn((name: string, text: string) => void written.push({ name, value: JSON.parse(text) })),
  release: vi.fn(),
  now: () => Date.now()
}

beforeEach(() => {
  host.tabs.mockImplementation(() => TABS)
  on = true
  lock = false
  written.length = 0
  vi.clearAllMocks()
  host.confirm.mockResolvedValue(true)
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const answer = () => written.at(-1)?.value
const run = (url: string): Promise<void> => new Shortcuts(host).handle(url)

describe('the actions of Shortcuts', () => {
  it('opens an address and a new tab, and says so', async () => {
    await run(request(`action=open&url=${encodeURIComponent('https://example.com/')}`))
    expect(host.openTab).toHaveBeenCalledWith('https://example.com/')
    expect(written).toEqual([{ name: NAME, value: { ok: true } }])
    await run(request('action=new-tab'))
    expect(host.newTab).toHaveBeenCalled()
    expect(host.confirm).not.toHaveBeenCalled()
  })

  it('shows the space a Focus filter names, whatever its case, and opens nothing', async () => {
    await run(request(`action=focus&space=${encodeURIComponent(' TRAVAIL ')}`))
    expect(host.showSpace).toHaveBeenCalledExactlyOnceWith('s2')
    expect(written).toEqual([{ name: NAME, value: { ok: true } }])
    expect(host.openTab).not.toHaveBeenCalled()
    expect(host.newTab).not.toHaveBeenCalled()
  })

  it('answers the same for a space that does not exist, selects none and logs it', async () => {
    await run(request('action=focus&space=Nope'))
    expect(host.showSpace).not.toHaveBeenCalled()
    expect(answer()).toEqual({ ok: true })
    expect(console.warn).toHaveBeenCalledWith('[shortcuts] the Focus filter names no space')
  })

  it('selects no space while the setting is off or Lucium is locked', async () => {
    on = false
    await run(request('action=focus&space=Travail'))
    expect(answer()).toEqual({ ok: false, reason: 'disabled' })
    on = true
    lock = true
    await run(request('action=focus&space=Travail'))
    expect(answer()).toEqual({ ok: false, reason: 'locked' })
    expect(host.showSpace).not.toHaveBeenCalled()
  })

  it('refuses all three while the setting is off', async () => {
    on = false
    for (const rest of ['action=open&url=https%3A%2F%2Fexample.com', 'action=new-tab', 'action=tabs']) {
      await run(request(rest))
      expect(answer(), rest).toEqual({ ok: false, reason: 'disabled' })
    }
    expect(host.openTab).not.toHaveBeenCalled()
    expect(host.newTab).not.toHaveBeenCalled()
    expect(host.confirm).not.toHaveBeenCalled()
    expect(host.tabs).not.toHaveBeenCalled()
  })

  it('refuses all three while Lucium is locked', async () => {
    lock = true
    await run(request('action=tabs'))
    expect(answer()).toEqual({ ok: false, reason: 'locked' })
    expect(host.confirm).not.toHaveBeenCalled()
  })

  it('gives the tabs only after an explicit yes', async () => {
    await run(request('action=tabs'))
    expect(host.confirm).toHaveBeenCalledWith(1, expect.any(AbortSignal))
    expect(answer()).toEqual({ ok: true, tabs: GIVEN })

    host.confirm.mockResolvedValue(false)
    await run(request('action=tabs'))
    expect(answer()).toEqual({ ok: false, reason: 'declined' })
  })

  it('gives nothing when the box fails', async () => {
    host.confirm.mockRejectedValue(new Error('no window'))
    await run(request('action=tabs'))
    expect(answer()).toEqual({ ok: false, reason: 'declined' })
    expect(console.error).toHaveBeenCalled()
  })

  it('closes a box nobody answers', async () => {
    let closed = false
    host.confirm.mockImplementation((_count, signal) => new Promise((resolve) => signal.addEventListener('abort', () => ((closed = true), resolve(false)))))
    const done = run(request('action=tabs'))
    await vi.advanceTimersByTimeAsync(SHORTCUT_CONFIRM_MS)
    await done
    expect(closed).toBe(true)
    expect(answer()).toEqual({ ok: false, reason: 'declined' })
  })

  it('looks again at the lock and the setting after the box', async () => {
    host.confirm.mockImplementation(async () => ((lock = true), true))
    await run(request('action=tabs'))
    expect(answer()).toEqual({ ok: false, reason: 'locked' })
    lock = false
    host.confirm.mockImplementation(async () => ((on = false), true))
    await run(request('action=tabs'))
    expect(answer()).toEqual({ ok: false, reason: 'disabled' })
    expect(host.tabs).toHaveBeenCalledTimes(2) // the two lists frozen before the boxes, never read again
  })

  it('gives no tab that was opened while the box was up: only what the question announced', async () => {
    const later = { id: 't2', title: 'Later', url: 'https://later.example/' }
    let open = TABS
    host.tabs.mockImplementation(() => open)
    host.confirm.mockImplementation(async () => ((open = [...TABS, later]), true))
    await run(request('action=tabs'))
    expect(host.confirm).toHaveBeenCalledWith(1, expect.any(AbortSignal))
    expect(answer()).toEqual({ ok: true, tabs: GIVEN })
  })

  it('gives no tab that stopped being readable while the box was up, and the announced words of the others', async () => {
    const two = [...TABS, { id: 't2', title: 'Second', url: 'https://b.example/' }]
    let open = two
    host.tabs.mockImplementation(() => open)
    host.confirm.mockImplementation(async () => ((open = [{ id: 't2', title: 'Changed', url: 'https://c.example/' }]), true))
    await run(request('action=tabs'))
    expect(answer()).toEqual({ ok: true, tabs: [{ title: 'Second', url: 'https://b.example/' }] })
  })

  it('takes the answers still there off their pasteboards when Lucium quits', async () => {
    const shortcuts = new Shortcuts(host)
    await shortcuts.handle(request('action=tabs'))
    shortcuts.dispose()
    expect(host.release).toHaveBeenCalledWith(NAME)
    await vi.advanceTimersByTimeAsync(SHORTCUT_REPLY_TTL_MS)
    expect(host.release).toHaveBeenCalledTimes(1)
  })

  it('asks one question at a time', async () => {
    let settle: (yes: boolean) => void = () => {}
    host.confirm.mockImplementation(() => new Promise((resolve) => (settle = resolve)))
    const shortcuts = new Shortcuts(host)
    const first = shortcuts.handle(request('action=tabs'))
    await shortcuts.handle(request('action=tabs'))
    expect(answer()).toEqual({ ok: false, reason: 'busy' })
    settle(false)
    await first
    expect(host.confirm).toHaveBeenCalledTimes(1)
  })

  it('answers a malformed request that says where, and ignores one that does not', async () => {
    await run(request('action=erase'))
    expect(answer()).toEqual({ ok: false, reason: 'invalid' })
    written.length = 0
    await run('lucium://shortcut?reply=general&action=tabs')
    expect(written).toEqual([])
    expect(host.confirm).not.toHaveBeenCalled()
  })

  it('cuts a flood, and writes nothing more', async () => {
    const shortcuts = new Shortcuts(host)
    for (let i = 0; i < 25; i++) await shortcuts.handle(request('action=new-tab'))
    expect(host.newTab).toHaveBeenCalledTimes(20)
    expect(written).toHaveLength(20)
  })

  it('takes the answer off the pasteboard after a moment', async () => {
    await run(request('action=tabs'))
    expect(host.release).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(SHORTCUT_REPLY_TTL_MS)
    expect(host.release).toHaveBeenCalledWith(NAME)
  })

  it('logs an answer that cannot be written, and never a title or an address', async () => {
    host.write.mockImplementationOnce(() => {
      throw new Error('pasteboard')
    })
    await run(request('action=tabs'))
    expect(console.error).toHaveBeenCalled()
    on = false
    await run(request('action=tabs'))
    const logged = JSON.stringify([vi.mocked(console.warn).mock.calls, vi.mocked(console.error).mock.calls.map((call) => String(call))])
    expect(logged).not.toContain('a.example')
    expect(logged).not.toContain('Private words')
  })
})
