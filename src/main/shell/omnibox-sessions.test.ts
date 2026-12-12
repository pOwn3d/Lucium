import { afterEach, describe, expect, it, vi } from 'vitest'
import { OMNIBOX_WAIT_MS, OmniboxSessions } from './omnibox-sessions'

const EXT = 'a'.repeat(32)
const OTHER = 'b'.repeat(32)

function rig(fail = false) {
  const told: Array<[string, string, unknown[]]> = []
  const sessions = new OmniboxSessions(async (extensionId, _profileId, event, args) => {
    if (fail) throw new Error('no worker')
    told.push([extensionId, event, args])
  })
  const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
  const idOf = (at: number): unknown => told[at]![2][1]
  return { sessions, told, tick, idOf, events: () => told.map(([, event]) => event) }
}

afterEach(() => vi.useRealTimers())

describe('the typing after an extension keyword', () => {
  it('starts once, asks for each text, and answers with what the extension suggests', async () => {
    const r = rig()
    const first = r.sessions.input(1, EXT, 'p', 're')
    await r.tick()
    r.sessions.suggest(EXT, 'p', r.idOf(1), [{ content: 'react', description: '<match>re</match>act' }])
    await expect(first).resolves.toEqual({ suggestions: [{ content: 'react', description: 'react' }] })
    const second = r.sessions.input(1, EXT, 'p', 'red')
    await r.tick()
    r.sessions.suggest(EXT, 'p', r.idOf(2), [])
    await second
    expect(r.events()).toEqual(['onInputStarted', 'onInputChanged', 'onInputChanged'])
    expect(r.told[2]![2][0]).toBe('red')
  })

  it('takes a suggestion for the question still waiting only, and from the extension and profile it was asked of', async () => {
    const r = rig()
    const first = r.sessions.input(1, EXT, 'p', 'a')
    await r.tick()
    const stale = r.idOf(1)
    const second = r.sessions.input(1, EXT, 'p', 'ab')
    await expect(first).resolves.toEqual({ suggestions: [] })
    await r.tick()
    const id = r.idOf(2)
    const items = [{ content: 'x', description: 'x' }]
    r.sessions.suggest(EXT, 'p', stale, items)
    r.sessions.suggest(OTHER, 'p', id, items)
    r.sessions.suggest(EXT, 'other', id, items)
    r.sessions.suggest(EXT, 'p', id, [{ content: 'y', description: 'y' }])
    await expect(second).resolves.toEqual({ suggestions: [{ content: 'y', description: 'y' }] })
  })

  it('does not wait for an extension that never suggests, and heads the list with its default suggestion', async () => {
    vi.useFakeTimers()
    const r = rig()
    r.sessions.setDefault(EXT, 'p', { description: 'Search <dim>%s</dim>' })
    const answer = r.sessions.input(1, EXT, 'p', 'a')
    await vi.advanceTimersByTimeAsync(OMNIBOX_WAIT_MS)
    await expect(answer).resolves.toEqual({ suggestions: [], defaultDescription: 'Search %s' })
    r.sessions.forget(EXT, 'p')
    const again = r.sessions.input(1, EXT, 'p', 'b')
    await vi.advanceTimersByTimeAsync(OMNIBOX_WAIT_MS)
    await expect(again).resolves.toEqual({ suggestions: [] })
    expect(() => r.sessions.setDefault(EXT, 'p', {})).toThrow('description')
  })

  it('tells the extension that the typing was left, once, and not after Enter', async () => {
    const r = rig()
    void r.sessions.input(1, EXT, 'p', 'a')
    r.sessions.cancel(1)
    r.sessions.cancel(1)
    await r.tick()
    expect(r.events().filter((event) => event === 'onInputCancelled')).toHaveLength(1)
    void r.sessions.input(1, EXT, 'p', 'a')
    await r.tick()
    expect(r.sessions.entered(1, EXT, 'p')).toBeDefined()
    r.sessions.cancel(1)
    await r.tick()
    expect(r.events().filter((event) => event === 'onInputCancelled')).toHaveLength(1)
    expect(r.sessions.entered(1, EXT, 'p')).toBeUndefined()
  })

  it('keeps the windows apart, and leaves one extension when another keyword is typed', async () => {
    const r = rig()
    void r.sessions.input(1, EXT, 'p', 'a')
    void r.sessions.input(2, EXT, 'p', 'b')
    void r.sessions.input(1, OTHER, 'p', 'c')
    await r.tick()
    expect(r.told.filter(([, event]) => event === 'onInputCancelled').map(([id]) => id)).toEqual([EXT])
    expect(r.sessions.entered(2, EXT, 'p')).toBeDefined()
  })

  /** A worker that takes its time to start: the first event is delivered only once `start` is called. */
  function slow() {
    const told: Array<[string, unknown]> = []
    let start = (): void => {}
    const starting = new Promise<void>((resolve) => (start = resolve))
    const sessions = new OmniboxSessions(async (_extensionId, _profileId, event, args) => {
      if (event === 'onInputStarted') await starting
      told.push([event, args[0]])
    })
    const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
    return { sessions, told, start, tick }
  }

  it('tells nothing of a text left before the worker had started', async () => {
    const r = slow()
    const answer = r.sessions.input(1, EXT, 'p', 'a')
    r.sessions.cancel(1)
    await r.tick()
    expect(r.told).toEqual([])
    r.start()
    await expect(answer).resolves.toEqual({ suggestions: [] })
    await r.tick()
    expect(r.told.map(([event]) => event)).toEqual(['onInputStarted', 'onInputCancelled'])
  })

  it('asks a worker that was starting for the last text only, after the start', async () => {
    vi.useFakeTimers()
    const r = slow()
    void r.sessions.input(1, EXT, 'p', 'a')
    void r.sessions.input(1, EXT, 'p', 'ab')
    await vi.advanceTimersByTimeAsync(0)
    expect(r.told).toEqual([])
    r.start()
    await vi.advanceTimersByTimeAsync(OMNIBOX_WAIT_MS)
    expect(r.told).toEqual([['onInputStarted', undefined], ['onInputChanged', 'ab']])
  })

  it('tells a worker that was not reached that the typing starts, at the next text', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    let down = true
    const told: string[] = []
    const sessions = new OmniboxSessions(async (_extensionId, _profileId, event) => {
      if (down) throw new Error('no worker')
      told.push(event)
    })
    await sessions.input(1, EXT, 'p', 'a')
    down = false
    void sessions.input(1, EXT, 'p', 'ab')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(told).toEqual(['onInputStarted', 'onInputChanged'])
    sessions.cancel(1)
    warn.mockRestore()
  })

  it('answers with nothing, and says so, when the extension cannot be told', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await expect(rig(true).sessions.input(1, EXT, 'p', 'a')).resolves.toEqual({ suggestions: [] })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be told'), 'no worker')
    warn.mockRestore()
  })
})
