// The fingerprint protection of the frames and the dedicated workers of a page (engine/inner-guard.ts): what is sent over the protocol session of the
// page, in which order, and what is never left waiting. The debugger is a stand-in; that a real page obeys these commands is the engine test's to say
// (src/main/smoke-probes-web.ts).

import { describe, expect, it, vi } from 'vitest'
import { FINGERPRINT_LEVELS, type FingerprintConfig } from '@shared/fingerprint'
import { frameGuardSource, workerGuardSource, type InnerTable } from '@shared/inner-guard'
import { InnerGuard, innerGuardFor, innerGuardOf, PAGE_FIRST_MS } from './inner-guard'
import { ProcessLocales } from './generic-locale'
import { OwnSession } from './own-session'
import { fakeDebugger, settle, type FakeDebugger } from './protocol.test-support'

const GUARD = '(function guard() {})'
const strict = (seed: number): FingerprintConfig => ({ ...FINGERPRINT_LEVELS.strict, seed })
const standard = (seed: number): FingerprintConfig => ({ ...FINGERPRINT_LEVELS.standard, seed })
const table = (origin: string, config: FingerprintConfig | null): InnerTable => ({ current: { origin, config }, fallback: standard(1000) })
const NEWS = table('https://news.test', strict(7))

function setup(dbg: FakeDebugger = fakeDebugger()) {
  const session = new OwnSession(dbg)
  const warn = vi.fn()
  let alive = true
  const guard = new InnerGuard({ debugger: dbg, session, guardText: GUARD, alive: () => alive, warn })
  const methods = (sessionId?: string): string[] => dbg.sent.filter((c) => c.sessionId === sessionId).map((c) => c.method)
  const attach = (type: string, sessionId: string, parent = ''): void => dbg.emit('Target.attachedToTarget', { sessionId, targetInfo: { type }, waitingForDebugger: true }, parent)
  return { dbg, session, guard, warn, methods, attach, die: () => void (alive = false) }
}

describe('the protection of the frames and the workers of a page', () => {
  it('costs nothing while nothing is asked: no session, no listener, no command', () => {
    const { dbg, guard } = setup()
    guard.set(null)
    guard.refresh()
    guard.stepAside()
    expect([dbg.calls, dbg.sent, dbg.listeners('message'), dbg.listeners('detach'), guard.on]).toEqual([[], [], 0, 0, false])
  })

  it('attaches one session, asks to be handed the frames of other sites and the workers at their start, and registers the script every document runs first', async () => {
    const { dbg, guard, warn } = setup()
    guard.set(NEWS)
    await settle()
    expect(dbg.calls).toEqual(['attach'])
    // The Page domain comes before the script: without it, a script is registered and never run.
    expect(dbg.sent.map((c) => c.method)).toEqual(['Target.setAutoAttach', 'Page.enable', 'Page.addScriptToEvaluateOnNewDocument'])
    expect(dbg.sent[0]!.params).toMatchObject({ autoAttach: true, waitForDebuggerOnStart: true, flatten: true })
    // A service worker is never held: an attached session would keep it running for ever.
    expect((dbg.sent[0]!.params as { filter: unknown[] }).filter[0]).toEqual({ type: 'service_worker', exclude: true })
    expect(dbg.sent[2]!.params).toEqual({ source: frameGuardSource(GUARD, NEWS) })
    expect(guard.on).toBe(true)
    expect(warn).not.toHaveBeenCalled()
  })

  it('sends nothing more for a new document of the same page, and replaces the script when the page or the strength changes: the new one is in before the old one is out', async () => {
    const { dbg, guard } = setup()
    guard.set(NEWS)
    await settle()
    guard.set({ ...NEWS })
    await settle()
    expect(dbg.sent).toHaveLength(3)
    const other = table('https://other.test', standard(9))
    guard.set(other)
    await settle()
    expect(dbg.sent.slice(3).map((c) => [c.method, c.params])).toEqual([
      ['Page.addScriptToEvaluateOnNewDocument', { source: frameGuardSource(GUARD, other) }],
      ['Page.removeScriptToEvaluateOnNewDocument', { identifier: '1' }]
    ])
    expect(dbg.calls).toEqual(['attach'])
  })

  it('takes the script it replaces out with the very next command, before any answer: no document starts with both', async () => {
    const { dbg, guard } = setup()
    guard.set(NEWS)
    await settle()
    const other = table('https://other.test', strict(9))
    // No wait: what the session reads right after the new script is the removal of the old one.
    guard.set(other)
    expect(dbg.sent.slice(-2).map((c) => [c.method, c.params])).toEqual([
      ['Page.addScriptToEvaluateOnNewDocument', { source: frameGuardSource(GUARD, other) }],
      ['Page.removeScriptToEvaluateOnNewDocument', { identifier: '1' }]
    ])
  })

  it('registers no script before the page is known: the first page of a tab gets its own script, and no stale one beside it', async () => {
    const { dbg, guard } = setup()
    guard.set({ current: null, fallback: standard(1000) })
    await settle()
    expect(dbg.sent.map((c) => c.method)).toEqual(['Target.setAutoAttach', 'Page.enable'])
    guard.set(NEWS)
    await settle()
    expect(dbg.sent.slice(2).map((c) => [c.method, c.params])).toEqual([['Page.addScriptToEvaluateOnNewDocument', { source: frameGuardSource(GUARD, NEWS) }]])
  })

  it('keeps one script at the end of changes that come faster than their answers', async () => {
    const { dbg, guard } = setup()
    guard.set(NEWS)
    guard.set(table('https://b.test', strict(2)))
    guard.set(table('https://c.test', strict(3)))
    await settle()
    const added = dbg.sent.filter((c) => c.method === 'Page.addScriptToEvaluateOnNewDocument').length
    const removed = dbg.sent.filter((c) => c.method === 'Page.removeScriptToEvaluateOnNewDocument').map((c) => (c.params as { identifier: string }).identifier)
    expect(added - removed.length).toBe(1)
    expect(new Set(removed).size).toBe(removed.length)
    // The one left is the last asked for.
    expect(dbg.sent.filter((c) => c.method === 'Page.addScriptToEvaluateOnNewDocument').at(-1)!.params).toEqual({ source: frameGuardSource(GUARD, table('https://c.test', strict(3))) })
  })

  it('gives a frame of another site the same script and the same watch, then lets it go', async () => {
    const { dbg, guard, methods, attach } = setup()
    guard.set(NEWS)
    await settle()
    attach('iframe', 'F1')
    await settle()
    expect(methods('F1')).toEqual(['Page.enable', 'Page.addScriptToEvaluateOnNewDocument', 'Target.setAutoAttach', 'Runtime.runIfWaitingForDebugger'])
    expect(dbg.sent.find((c) => c.sessionId === 'F1' && c.method === 'Page.addScriptToEvaluateOnNewDocument')!.params).toEqual({ source: frameGuardSource(GUARD, NEWS) })
    // The page changes: the frame's session follows, until the frame is gone.
    guard.set(table('https://other.test', null))
    await settle()
    expect(methods('F1').slice(4)).toEqual(['Page.addScriptToEvaluateOnNewDocument', 'Page.removeScriptToEvaluateOnNewDocument'])
    dbg.emit('Target.detachedFromTarget', { sessionId: 'F1' })
    guard.set(NEWS)
    await settle()
    expect(methods('F1')).toHaveLength(6)
  })

  it('lets a frame or a worker go once the event that hands it over is over, never from within it', async () => {
    // Electron emits the event inside the call that attaches the target, before the browser holds the frame: a resume sent then is lost.
    const { guard, methods, attach } = setup()
    guard.set(NEWS)
    await settle()
    attach('iframe', 'F1')
    attach('worker', 'W1')
    attach('service_worker', 'S1')
    expect([...methods('F1'), ...methods('W1'), ...methods('S1')]).not.toContain('Runtime.runIfWaitingForDebugger')
    expect(methods(undefined)).not.toContain('Target.detachFromTarget')
    await settle()
    for (const id of ['F1', 'W1', 'S1']) expect(methods(id).at(-1), id).toBe('Runtime.runIfWaitingForDebugger')
    expect(methods(undefined).at(-1)).toBe('Target.detachFromTarget')
  })

  it('makes a worker evaluate the guard with what the page gets before it is let go, and watches the workers it starts', async () => {
    const { dbg, guard, methods, attach, warn } = setup()
    guard.set(NEWS)
    await settle()
    attach('worker', 'W1')
    attach('worker', 'W2', 'W1')
    await settle()
    for (const id of ['W1', 'W2']) expect(methods(id), id).toEqual(['Runtime.evaluate', 'Debugger.enable', 'Debugger.setInstrumentationBreakpoint', 'Target.setAutoAttach', 'Runtime.runIfWaitingForDebugger'])
    expect(dbg.sent.find((c) => c.sessionId === 'W1')!.params).toEqual({ expression: workerGuardSource(GUARD, strict(7)) })
    expect(warn).not.toHaveBeenCalled()
  })

  it('reads navigator.gpu right before the first script of a worker in the strict strength, then turns the debugger off: the script runs once masked', async () => {
    const { dbg, guard, attach, warn } = setup()
    guard.set(NEWS)
    await settle()
    attach('worker', 'W1')
    await settle()
    expect(dbg.sent.find((c) => c.method === 'Debugger.setInstrumentationBreakpoint')!.params).toEqual({ instrumentation: 'beforeScriptExecution' })
    const before = dbg.sent.length
    dbg.emit('Debugger.paused', { reason: 'instrumentation' }, 'W1')
    expect(dbg.sent.slice(before).map((c) => [c.sessionId, c.method, c.params])).toEqual([
      ['W1', 'Runtime.evaluate', { expression: 'void navigator.gpu' }],
      ['W1', 'Debugger.disable', undefined]
    ])
    // Another stop of the same worker, or one of a session never asked, is not ours to answer.
    dbg.emit('Debugger.paused', { reason: 'other' }, 'W1')
    dbg.emit('Debugger.paused', { reason: 'other' }, 'X9')
    expect(dbg.sent).toHaveLength(before + 2)
    expect(warn).not.toHaveBeenCalled()
  })

  it('asks no debugger of a worker in the standard strength', async () => {
    const { guard, methods, attach } = setup()
    guard.set(table('https://news.test', standard(7)))
    await settle()
    attach('worker', 'W1')
    await settle()
    expect(methods('W1')).toEqual(['Runtime.evaluate', 'Target.setAutoAttach', 'Runtime.runIfWaitingForDebugger'])
  })

  it('keeps no debugger on a worker that refused the stop before its first script, and says why', async () => {
    const { dbg, guard, methods, attach, warn } = setup()
    guard.set(NEWS)
    await settle()
    const refused = new Error('refused')
    dbg.answer = (command) => {
      if (command.method === 'Debugger.setInstrumentationBreakpoint') throw refused
      return {}
    }
    attach('worker', 'W1')
    await settle()
    await settle()
    expect(methods('W1')).toContain('Debugger.disable')
    expect(methods('W1')).toContain('Runtime.runIfWaitingForDebugger')
    expect(warn).toHaveBeenCalledWith('the command Debugger.setInstrumentationBreakpoint failed', refused)
  })

  it('forgets a worker that went before its first script', async () => {
    const { dbg, guard, attach } = setup()
    guard.set(NEWS)
    await settle()
    attach('worker', 'W1')
    await settle()
    dbg.emit('Target.detachedFromTarget', { sessionId: 'W1' })
    const before = dbg.sent.length
    dbg.emit('Debugger.paused', { reason: 'instrumentation' }, 'W1')
    expect(dbg.sent).toHaveLength(before)
  })

  it('lets the worker of a site left out go as it is, and gives a worker the strength of the moment while no page is known yet', async () => {
    const left = setup()
    left.guard.set(table('https://skip.test', null))
    left.attach('worker', 'W1')
    await settle()
    expect(left.methods('W1')).toEqual(['Target.setAutoAttach', 'Runtime.runIfWaitingForDebugger'])

    const early = setup()
    early.guard.set({ current: null, fallback: standard(1000) })
    early.attach('worker', 'W1')
    await settle()
    expect(early.dbg.sent.find((c) => c.method === 'Runtime.evaluate')!.params).toEqual({ expression: workerGuardSource(GUARD, standard(1000)) })
  })

  it('says so when the guard threw in a worker', async () => {
    const { dbg, guard, attach, warn } = setup()
    dbg.answer = (command) => (command.method === 'Runtime.evaluate' ? { exceptionDetails: { text: 'Uncaught' } } : { identifier: 'x' })
    guard.set(NEWS)
    attach('worker', 'W1')
    await settle()
    expect(warn).toHaveBeenCalledWith('the guard threw in a worker, which runs unprotected', 'Uncaught')
  })

  it('lets go, and gives back, a target that is not its to protect (a service worker that slipped through, anything unknown)', async () => {
    const { guard, methods, attach } = setup()
    guard.set(NEWS)
    await settle()
    attach('service_worker', 'S1')
    attach('other', 'O1', 'F9')
    await settle()
    expect(methods('S1')).toEqual(['Runtime.runIfWaitingForDebugger'])
    expect(methods('O1')).toEqual(['Runtime.runIfWaitingForDebugger'])
    expect(methods(undefined).slice(3)).toEqual(['Target.detachFromTarget'])
    expect(methods('F9')).toEqual(['Target.detachFromTarget'])
  })

  it('never leaves a frame or a worker waiting: it is let go when every command before failed, and the failures are told', async () => {
    const { dbg, guard, methods, attach, warn } = setup()
    guard.set(NEWS)
    await settle()
    dbg.answer = (command) => {
      if (command.method !== 'Runtime.runIfWaitingForDebugger') throw new Error('refused')
      return {}
    }
    attach('iframe', 'F1')
    attach('worker', 'W1')
    await settle()
    expect(methods('F1').at(-1)).toBe('Runtime.runIfWaitingForDebugger')
    expect(methods('W1').at(-1)).toBe('Runtime.runIfWaitingForDebugger')
    expect(warn.mock.calls.map(([what]) => what)).toEqual(expect.arrayContaining(['the command Page.addScriptToEvaluateOnNewDocument failed', 'the command Runtime.evaluate failed', 'the command Target.setAutoAttach failed']))
  })

  it('lets a frame go, and says why, when its script could not even be written', async () => {
    const { guard, methods, attach, warn } = setup()
    const broken: InnerTable = { ...NEWS }
    guard.set(broken)
    await settle()
    // A table that cannot be turned into text: nothing like it is ever built, which is why the frame must still be let go if it happens.
    ;(broken as { current: unknown }).current = { origin: 'https://news.test', config: 1n }
    attach('iframe', 'F1')
    await settle()
    expect(methods('F1')).toEqual(['Page.enable', 'Runtime.runIfWaitingForDebugger'])
    expect(warn).toHaveBeenCalledWith('cannot protect a iframe of the page', expect.any(TypeError))
  })

  it('says so when what it asked of a shared session cannot be taken back, or when its own session cannot be detached', async () => {
    const shared = setup()
    shared.session.acquire('color-scheme')
    shared.guard.set(NEWS)
    await settle()
    shared.dbg.answer = () => {
      throw new Error('refused')
    }
    shared.guard.set(null)
    await settle()
    expect(shared.warn.mock.calls.map(([what]) => what)).toEqual([
      'the command Target.setAutoAttach failed while the protection of the frames was taken away',
      'the command Page.removeScriptToEvaluateOnNewDocument failed while the protection of the frames was taken away',
      'the command Page.disable failed while the protection of the frames was taken away'
    ])

    const alone = setup()
    alone.guard.set(NEWS)
    await settle()
    const stuck = new Error('cannot detach')
    alone.dbg.detach = () => {
      throw stuck
    }
    alone.guard.set(null)
    expect(alone.warn).toHaveBeenCalledWith('cannot detach the session that protected the frames and the workers of the page', stuck)
  })

  it('asks again at the next document for a script that could not be registered, instead of believing it is there', async () => {
    const { dbg, guard, warn } = setup()
    dbg.answer = () => {
      throw new Error('not now')
    }
    guard.set(NEWS)
    await settle()
    expect(warn).toHaveBeenCalledWith('the command Page.addScriptToEvaluateOnNewDocument failed', expect.any(Error))
    dbg.answer = () => ({ identifier: 'late' })
    guard.set({ ...NEWS })
    await settle()
    expect(dbg.sent.filter((c) => c.method === 'Page.addScriptToEvaluateOnNewDocument')).toHaveLength(2)
  })

  it('never takes a session that is someone else\'s, and comes at the next document once it is free', async () => {
    const { dbg, guard, warn } = setup()
    dbg.attachForeign()
    guard.set(NEWS)
    expect([dbg.calls, dbg.sent, guard.on]).toEqual([[], [], false])
    expect(warn).not.toHaveBeenCalled()
    dbg.detach()
    guard.refresh()
    await settle()
    expect(guard.on).toBe(true)
    expect(dbg.sent.map((c) => c.method)).toEqual(['Target.setAutoAttach', 'Page.enable', 'Page.addScriptToEvaluateOnNewDocument'])
  })

  it('says why when the session cannot be attached, and tries again later', () => {
    const { dbg, guard, warn } = setup()
    dbg.attachFails = new Error('target crashed')
    guard.set(NEWS)
    expect(warn).toHaveBeenCalledWith('cannot attach the session that protects the frames and the workers of the page', dbg.attachFails)
    expect(guard.on).toBe(false)
    dbg.attachFails = null
    guard.refresh()
    expect(guard.on).toBe(true)
  })

  it('steps aside for an extension that debugs the page (the session is detached, nothing of ours is left listening), and comes back afterwards', async () => {
    const { dbg, guard } = setup()
    guard.set(NEWS)
    await settle()
    guard.stepAside()
    expect([dbg.isAttached(), dbg.listeners('message'), dbg.listeners('detach'), guard.on]).toEqual([false, 0, 0, false])
    const before = dbg.sent.length
    // A frame that shows up while we are away is not ours to answer.
    dbg.emit('Target.attachedToTarget', { sessionId: 'F1', targetInfo: { type: 'iframe' } })
    expect(dbg.sent).toHaveLength(before)
    guard.refresh()
    await settle()
    expect(dbg.calls).toEqual(['attach', 'detach', 'attach'])
    expect(dbg.sent.slice(before).map((c) => c.method)).toEqual(['Target.setAutoAttach', 'Page.enable', 'Page.addScriptToEvaluateOnNewDocument'])
  })

  it('gives the session back when the protection goes off; shared with the colour scheme, it stays and what we asked is taken back by hand', async () => {
    const alone = setup()
    alone.guard.set(NEWS)
    await settle()
    alone.guard.set(null)
    expect(alone.dbg.calls).toEqual(['attach', 'detach'])
    alone.guard.refresh()
    expect(alone.dbg.calls).toEqual(['attach', 'detach'])

    const shared = setup()
    shared.session.acquire('color-scheme')
    shared.guard.set(NEWS)
    await settle()
    const before = shared.dbg.sent.length
    shared.guard.set(null)
    await settle()
    expect(shared.dbg.calls).toEqual(['attach'])
    expect(shared.dbg.sent.slice(before).map((c) => [c.method, c.params])).toEqual([
      ['Target.setAutoAttach', { autoAttach: false, waitForDebuggerOnStart: false, flatten: true }],
      ['Page.removeScriptToEvaluateOnNewDocument', { identifier: '1' }],
      ['Page.disable', {}]
    ])
    expect(shared.session.holds('color-scheme')).toBe(true)
  })

  it('forgets a session detached from outside (DevTools, a crash) and attaches a new one at the next document, with its script', async () => {
    const { dbg, guard, warn } = setup()
    guard.set(NEWS)
    await settle()
    dbg.lose()
    expect([guard.on, dbg.listeners('message')]).toEqual([false, 0])
    guard.set({ ...NEWS })
    await settle()
    expect(dbg.calls).toEqual(['attach', 'attach'])
    expect(dbg.sent.filter((c) => c.method === 'Page.addScriptToEvaluateOnNewDocument')).toHaveLength(2)
    expect(warn).not.toHaveBeenCalled()
  })

  it('sends nothing to a page that is gone, and says nothing of the commands that end with it', async () => {
    const { dbg, guard, warn, die } = setup()
    guard.set(NEWS)
    await settle()
    die()
    dbg.answer = () => {
      throw new Error('target closed')
    }
    const before = dbg.sent.length
    guard.set(table('https://other.test', strict(2)))
    await settle()
    guard.set(null)
    expect(dbg.sent).toHaveLength(before)
    expect(warn).not.toHaveBeenCalled()
    expect(dbg.calls).toEqual(['attach'])
  })

  it('says nothing of the commands that fail because their frame or worker went before they were read', async () => {
    const { dbg, guard, attach, warn } = setup()
    guard.set(NEWS)
    await settle()
    dbg.answer = () => {
      throw new Error('session not found')
    }
    attach('worker', 'W1')
    attach('iframe', 'F1')
    dbg.emit('Target.detachedFromTarget', { sessionId: 'W1' })
    dbg.emit('Target.detachedFromTarget', { sessionId: 'F1' })
    await settle()
    expect(warn).not.toHaveBeenCalled()
  })

  it('is one per web contents', () => {
    const owner = {}
    expect(innerGuardOf(owner)).toBeUndefined()
    const { guard } = setup()
    const make = vi.fn(() => guard)
    expect(innerGuardFor(owner, make)).toBe(guard)
    expect(innerGuardFor(owner, make)).toBe(guard)
    expect(make).toHaveBeenCalledTimes(1)
    expect(innerGuardOf(owner)).toBe(guard)
  })
})

const EMULATION = ['Emulation.setTimezoneOverride', 'Emulation.setLocaleOverride', 'Emulation.setUserAgentOverride']
const REFUSAL = 'Another locale override is already in effect'

/** A page whose guard asks for the generic time zone and language, in a process the test moves, with the coordinator it shares with others. */
function localeSetup(coordinator = new ProcessLocales(), dbg: FakeDebugger = fakeDebugger()) {
  const session = new OwnSession(dbg)
  const warn = vi.fn()
  let process: string | null = '7'
  const guard = new InnerGuard({ debugger: dbg, session, guardText: GUARD, alive: () => true, warn, locales: { coordinator, processOf: () => process } })
  const emulation = (sessionId?: string) => dbg.sent.filter((c) => c.sessionId === sessionId && c.method.startsWith('Emulation.')).map((c) => [c.method, c.params])
  const methods = (sessionId?: string): string[] => dbg.sent.filter((c) => c.sessionId === sessionId).map((c) => c.method)
  const attach = (type: string, sessionId: string, parent = ''): void => dbg.emit('Target.attachedToTarget', { sessionId, targetInfo: { type }, waitingForDebugger: true }, parent)
  return { dbg, session, guard, warn, coordinator, emulation, methods, attach, moveTo: (to: string | null) => void (process = to) }
}

/** The locale command of `sessionId` (undefined: the page's) is refused, as in a process another session holds. */
const refuseLocaleOf = (dbg: FakeDebugger, sessionId: string | undefined): void => {
  const before = dbg.answer
  dbg.answer = (command) => {
    if (command.method === 'Emulation.setLocaleOverride' && command.sessionId === sessionId) throw new Error(REFUSAL)
    return before(command)
  }
}

describe('the generic time zone and language of the strict mode, over the same session', () => {
  it('asks nothing of a page whose engine gives no coordinator, nor of a page that is not protected', async () => {
    const plain = setup()
    plain.guard.set(NEWS)
    plain.guard.setGenericLocale(true)
    await settle()
    expect(plain.dbg.sent.some((c) => c.method.startsWith('Emulation.'))).toBe(false)

    const off = localeSetup()
    off.guard.setGenericLocale(true)
    await settle()
    expect(off.dbg.sent).toEqual([])
    expect(off.coordinator.size).toBe(0)
  })

  it('does not remember a request made while the page is not protected: protected later, it is asked nothing until it asks again', async () => {
    const { guard, dbg, coordinator } = localeSetup()
    guard.setGenericLocale(true)
    guard.set(NEWS)
    await settle()
    expect(dbg.sent.some((c) => c.method.startsWith('Emulation.'))).toBe(false)
    expect(coordinator.size).toBe(0)
    guard.setGenericLocale(true)
    await settle()
    expect(dbg.sent.filter((c) => c.method.startsWith('Emulation.'))).toHaveLength(3)
  })

  it('gives the generic values to frames and dedicated workers only: a service worker that slipped through, or an unknown target, is let go with none', async () => {
    const { guard, emulation, methods, coordinator, attach } = localeSetup()
    guard.set(NEWS)
    guard.setGenericLocale(true)
    await settle()
    attach('service_worker', 'S1')
    attach('other', 'O1', 'F9')
    await settle()
    await settle()
    expect(emulation('S1')).toEqual([])
    expect(emulation('O1')).toEqual([])
    expect(methods('S1')).toEqual(['Runtime.runIfWaitingForDebugger'])
    expect(methods('O1')).toEqual(['Runtime.runIfWaitingForDebugger'])
    // Only the page is in the coordinator: a session that is detached at once must never be asked to hold a process.
    expect(coordinator.size).toBe(1)
  })

  it('asks the page for UTC and en-US once, and holds its process; the same document again asks nothing more', async () => {
    const { guard, emulation, coordinator, warn } = localeSetup()
    guard.set(NEWS)
    guard.setGenericLocale(true)
    await settle()
    expect(emulation(undefined)).toEqual([
      ['Emulation.setTimezoneOverride', { timezoneId: 'UTC' }],
      ['Emulation.setLocaleOverride', { locale: 'en-US' }],
      ['Emulation.setUserAgentOverride', { userAgent: '', acceptLanguage: 'en-US,en' }]
    ])
    guard.set({ ...NEWS })
    guard.setGenericLocale(true)
    await settle()
    expect(emulation(undefined)).toHaveLength(3)
    expect(coordinator.size).toBe(1)
    expect(warn).not.toHaveBeenCalled()
  })

  it('asks again when the page starts a document in another process, and the old process is asked again by whoever is left in it', async () => {
    const coordinator = new ProcessLocales()
    const a = localeSetup(coordinator)
    const b = localeSetup(coordinator)
    a.guard.set(NEWS)
    a.guard.setGenericLocale(true)
    await settle()
    refuseLocaleOf(b.dbg, undefined)
    b.guard.set(NEWS)
    b.guard.setGenericLocale(true)
    await settle()
    expect(b.emulation(undefined)).toHaveLength(3)
    b.dbg.answer = () => ({})
    a.moveTo('8')
    a.guard.setGenericLocale(true)
    await settle()
    expect(a.emulation(undefined)).toHaveLength(6)
    // Page b, left alone in process 7 with the real values, takes it.
    expect(b.emulation(undefined)).toHaveLength(6)
  })

  it('takes the commands before anything inside the page: a guard that engages late sends them before it asks for the frames and the workers', async () => {
    const { dbg, guard, methods } = localeSetup()
    dbg.attachForeign()
    guard.set(NEWS)
    guard.setGenericLocale(true)
    expect(dbg.sent).toEqual([])
    dbg.lose()
    guard.refresh()
    await settle()
    expect(methods(undefined).slice(0, 5)).toEqual([...EMULATION, 'Target.setAutoAttach', 'Page.enable'])
  })

  it('asks a frame and a worker before letting them go, after the page answered', async () => {
    const { dbg, guard, methods, attach } = localeSetup()
    let answerPage: (value: unknown) => void = () => {}
    const before = dbg.answer
    dbg.answer = (command) => (command.method === 'Emulation.setLocaleOverride' && command.sessionId === undefined ? new Promise((resolve) => (answerPage = resolve)) : before(command))
    guard.set(NEWS)
    guard.setGenericLocale(true)
    attach('worker', 'W1')
    attach('iframe', 'F1')
    await settle()
    // The page has not answered: the worker and the frame wait, unasked.
    expect([methods('W1'), methods('F1')]).toEqual([['Runtime.evaluate', 'Debugger.enable', 'Debugger.setInstrumentationBreakpoint', 'Target.setAutoAttach'], ['Page.enable', 'Page.addScriptToEvaluateOnNewDocument', 'Target.setAutoAttach']])
    answerPage({})
    await settle()
    expect(methods('W1')).toEqual(['Runtime.evaluate', 'Debugger.enable', 'Debugger.setInstrumentationBreakpoint', 'Target.setAutoAttach', ...EMULATION, 'Runtime.runIfWaitingForDebugger'])
    expect(methods('F1').slice(-4)).toEqual([...EMULATION, 'Runtime.runIfWaitingForDebugger'])
  })

  it('never keeps a frame or a worker waiting on a page that does not answer', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const { dbg, guard, methods, attach } = localeSetup()
      const before = dbg.answer
      dbg.answer = (command) => (command.sessionId === undefined && command.method.startsWith('Emulation.') ? new Promise(() => {}) : before(command))
      guard.set(NEWS)
      guard.setGenericLocale(true)
      attach('worker', 'W1')
      await settle()
      expect(methods('W1')).not.toContain('Runtime.runIfWaitingForDebugger')
      vi.advanceTimersByTime(PAGE_FIRST_MS)
      await settle()
      expect(methods('W1')).toEqual(['Runtime.evaluate', 'Debugger.enable', 'Debugger.setInstrumentationBreakpoint', 'Target.setAutoAttach', ...EMULATION, 'Runtime.runIfWaitingForDebugger'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('puts a worker in the process of the page, and a frame of another site and its workers in an unknown one', async () => {
    const { guard, attach, coordinator } = localeSetup()
    const join = vi.spyOn(coordinator, 'join')
    guard.set(NEWS)
    guard.setGenericLocale(true)
    attach('worker', 'W1')
    attach('iframe', 'F1')
    attach('worker', 'FW1', 'F1')
    await settle()
    await settle()
    expect(join.mock.calls.map(([id, member]) => [id.replace(/^page\d+:/, ''), member.process, member.page])).toEqual([
      ['', '7', true],
      ['W1', '7', false],
      ['F1', null, false],
      ['FW1', null, false]
    ])
  })

  it('asks the others again when the frame that held a process goes, and when the page loses its session (the holder left: the real values came back)', async () => {
    const coordinator = new ProcessLocales()
    const a = localeSetup(coordinator)
    const b = localeSetup(coordinator)
    a.guard.set(NEWS)
    a.guard.setGenericLocale(true)
    a.attach('iframe', 'F1')
    await settle()
    await settle()
    // Page b shares process 7 with page a, which holds it: b is refused, as long as a is there.
    refuseLocaleOf(b.dbg, undefined)
    b.guard.set(NEWS)
    b.guard.setGenericLocale(true)
    await settle()
    expect(b.emulation(undefined)).toHaveLength(3)
    // The frame of another site held its own process: when it goes, page b may be in it and is asked; page a holds 7 and is not.
    a.dbg.emit('Target.detachedFromTarget', { sessionId: 'F1' })
    await settle()
    expect([a.emulation(undefined).length, b.emulation(undefined).length]).toEqual([3, 6])
    // The session of page a is detached from outside (DevTools, an extension): page b is asked, and takes process 7.
    b.dbg.answer = () => ({})
    a.dbg.lose()
    await settle()
    expect(b.emulation(undefined)).toHaveLength(9)
    expect(coordinator.size).toBe(1)
  })

  it('gives the values back on the way to a site left out, and asks again on the way back', async () => {
    const { guard, emulation, coordinator } = localeSetup()
    guard.set(NEWS)
    guard.setGenericLocale(true)
    await settle()
    guard.setGenericLocale(false)
    await settle()
    expect(emulation(undefined).slice(3)).toEqual([
      ['Emulation.setTimezoneOverride', { timezoneId: '' }],
      ['Emulation.setLocaleOverride', {}],
      ['Emulation.setUserAgentOverride', { userAgent: '', acceptLanguage: '' }]
    ])
    expect(coordinator.size).toBe(0)
    guard.setGenericLocale(false)
    guard.setGenericLocale(true)
    await settle()
    expect(emulation(undefined)).toHaveLength(9)
  })

  it('takes them back by hand from a session it shares with the colour scheme when the protection goes, and with the session when it is its own', async () => {
    const shared = localeSetup()
    shared.session.acquire('color-scheme')
    shared.guard.set(NEWS)
    shared.guard.setGenericLocale(true)
    await settle()
    shared.guard.set(null)
    await settle()
    expect(shared.emulation(undefined).slice(3).map(([method]) => method)).toEqual(EMULATION)
    expect(shared.coordinator.size).toBe(0)

    const alone = localeSetup()
    alone.guard.set(NEWS)
    alone.guard.setGenericLocale(true)
    await settle()
    alone.guard.set(null)
    expect(alone.dbg.calls).toEqual(['attach', 'detach'])
    expect(alone.coordinator.size).toBe(0)
  })

  it('says nothing of a locale refused because another session holds the process, and tells any other failure', async () => {
    const refused = localeSetup()
    refuseLocaleOf(refused.dbg, undefined)
    refused.guard.set(NEWS)
    refused.guard.setGenericLocale(true)
    await settle()
    expect(refused.warn).not.toHaveBeenCalled()

    const broken = localeSetup()
    broken.dbg.answer = (command) => {
      if (command.method === 'Emulation.setTimezoneOverride') throw new Error('bad')
      return {}
    }
    broken.guard.set(NEWS)
    broken.guard.setGenericLocale(true)
    await settle()
    expect(broken.warn).toHaveBeenCalledWith('the command Emulation.setTimezoneOverride failed', expect.any(Error))
  })

  it('leaves the coordinator with the page when the page is gone', async () => {
    const { guard, coordinator, attach } = localeSetup()
    guard.set(NEWS)
    guard.setGenericLocale(true)
    attach('worker', 'W1')
    await settle()
    await settle()
    expect(coordinator.size).toBe(2)
    guard.gone()
    expect(coordinator.size).toBe(0)
  })
})
