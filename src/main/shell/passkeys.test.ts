import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { accountLabel, installPasskeys, type PasskeyDeps } from './passkeys'

const GROUP = 'ABCDE12345.app.lucium.browser.webauthn'
const frame = {} as never
const window = {} as never
const ALICE = { credentialId: 'id-a', name: 'alice@example.com', displayName: 'Alice' }
const BOB = { credentialId: 'id-b', name: 'bob@example.com' }

type Listener = (event: { preventDefault(): void }, details: unknown, callback: (id?: string | null) => void) => void

function fakeSession(persistent = true) {
  const listeners: Array<[string, Listener]> = []
  const preloads: Array<{ id?: string; filePath: string; excludeMatches?: string[] }> = []
  return {
    listeners,
    preloads,
    isPersistent: () => persistent,
    on: (name: string, listener: Listener) => void listeners.push([name, listener]),
    registerPreloadScript: (script: { id?: string; filePath: string; excludeMatches?: string[] }) => void preloads.push(script)
  }
}

function harness(change: Partial<PasskeyDeps> & { response?: number } = {}) {
  let created: ((ses: unknown) => void) | null = null
  const app = { on: vi.fn((_name: string, listener: (ses: unknown) => void) => void (created = listener)), configureWebAuthn: vi.fn() }
  const showMessageBox = vi.fn(async () => ({ response: change.response ?? 0 }))
  const log = vi.fn()
  const passkeys = installPasskeys({ group: GROUP, app: app as never, windowOf: () => window, showMessageBox, log, ...change })
  const open = (persistent = true) => {
    const ses = fakeSession(persistent)
    created?.(ses)
    return ses
  }
  /** Asks the session for an account, as Electron does; resolves with what the callback was given. */
  const ask = (ses: ReturnType<typeof fakeSession>, accounts: unknown[], from: unknown = frame) => {
    const answers: unknown[] = []
    const preventDefault = vi.fn()
    ses.listeners[0]![1]({ preventDefault }, { relyingPartyId: 'example.com', accounts, frame: from }, (id) => void answers.push(id))
    return { answers, preventDefault, answered: () => vi.waitFor(() => expect(answers).toHaveLength(1)) }
  }
  return { passkeys, app, showMessageBox, log, open, ask }
}

beforeEach(() => setLanguage('fr'))

describe('passkeys without the right to a keychain access group', () => {
  it('does nothing at all: no listener on the application, no call to configure', () => {
    for (const group of ['', '  ']) {
      const { passkeys, app } = harness({ group })
      passkeys.configure()
      expect(app.on).not.toHaveBeenCalled()
      expect(app.configureWebAuthn).not.toHaveBeenCalled()
    }
  })
})

describe('passkeys in a build signed for them', () => {
  it('tells Electron the group and the sentence of the prompt, once, and again when the language changes', () => {
    const { passkeys, app } = harness()
    passkeys.configure()
    passkeys.configure()
    setLanguage('en')
    passkeys.configure()
    expect(app.configureWebAuthn.mock.calls).toEqual([
      [{ touchID: { keychainAccessGroup: GROUP, promptReason: 'vérifier votre identité sur $1' } }],
      [{ touchID: { keychainAccessGroup: GROUP, promptReason: 'verify your identity on $1' } }]
    ])
  })

  it('says why Touch ID could not be configured and goes on', () => {
    const { passkeys, app, log } = harness()
    const error = new Error('refused')
    app.configureWebAuthn.mockImplementation(() => {
      throw error
    })
    expect(() => passkeys.configure()).not.toThrow()
    expect(log).toHaveBeenCalledWith('[passkeys] Touch ID could not be configured:', error)
  })

  it('listens on every session, and keeps the passkeys of a session held in memory off this Mac', () => {
    const { open } = harness()
    const kept = open(true)
    const inMemory = open(false)
    for (const ses of [kept, inMemory]) expect(ses.listeners.map(([name]) => name)).toEqual(['select-webauthn-account'])
    expect(kept.preloads).toEqual([])
    expect(inMemory.preloads.map((script) => script.id)).toEqual(['lucium-private-passkeys'])
    // No script of Lucium goes to the Google sign-in pages: the engine refuses them by a header (shared/passkeys.ts).
    expect(inMemory.preloads[0]!.excludeMatches).toEqual(['https://accounts.google.com/*', 'https://accounts.youtube.com/*'])
  })

  it('answers a single account without asking', async () => {
    const { open, ask, showMessageBox } = harness()
    const request = ask(open(), [ALICE])
    await request.answered()
    expect(request.answers).toEqual(['id-a'])
    expect(request.preventDefault).toHaveBeenCalled()
    expect(showMessageBox).not.toHaveBeenCalled()
  })

  it('asks which account when there are several, and answers the one picked', async () => {
    const { open, ask, showMessageBox } = harness({ response: 1 })
    const request = ask(open(), [ALICE, BOB])
    await request.answered()
    expect(request.answers).toEqual(['id-b'])
    expect(showMessageBox).toHaveBeenCalledWith(window, expect.objectContaining({ message: expect.stringMatching(/^Avec quel compte se connecter à example\.com\s\?$/), buttons: ['Alice — alice@example.com', 'bob@example.com', 'Annuler'], cancelId: 2 }))
  })

  it('cancels when the box is cancelled, when the frame or its window is gone', async () => {
    const cancelled = harness({ response: 2 })
    const first = cancelled.ask(cancelled.open(), [ALICE, BOB])
    await first.answered()
    const noWindow = harness({ windowOf: () => null })
    const second = noWindow.ask(noWindow.open(), [ALICE, BOB])
    await second.answered()
    const third = noWindow.ask(noWindow.open(), [ALICE, BOB], null)
    await third.answered()
    expect([first.answers, second.answers, third.answers]).toEqual([[undefined], [undefined], [undefined]])
    expect(noWindow.showMessageBox).not.toHaveBeenCalled()
  })

  it('shows one box at a time', async () => {
    const { open, ask, showMessageBox } = harness()
    let close: (answer: { response: number }) => void = () => {}
    showMessageBox.mockImplementationOnce(() => new Promise((done) => (close = done)))
    const ses = open()
    const first = ask(ses, [ALICE, BOB])
    const second = ask(ses, [ALICE, BOB])
    await second.answered()
    expect(second.answers).toEqual([undefined])
    close({ response: 0 })
    await first.answered()
    expect(first.answers).toEqual(['id-a'])
    expect(showMessageBox).toHaveBeenCalledTimes(1)
  })

  it('cancels and says why when the box cannot be shown, then asks again the next time', async () => {
    const { open, ask, showMessageBox, log } = harness()
    const error = new Error('no box')
    showMessageBox.mockRejectedValueOnce(error)
    const ses = open()
    const failed = ask(ses, [ALICE, BOB])
    await failed.answered()
    expect(failed.answers).toEqual([undefined])
    expect(log).toHaveBeenCalledWith('[passkeys] the account could not be chosen, the sign-in is cancelled:', error)
    const next = ask(ses, [ALICE, BOB])
    await next.answered()
    expect(next.answers).toEqual(['id-a'])
  })
})

describe('what the engine and the box are told', () => {
  it('says whether the build serves passkeys', () => {
    expect(harness().passkeys.served).toBe(true)
    expect(harness({ group: '' }).passkeys.served).toBe(false)
  })

  it('never cuts the domain of the site: its end says who asks', async () => {
    const { open, showMessageBox } = harness()
    const site = `${'login.'.repeat(20)}evil.example`
    const ses = open()
    ses.listeners[0]![1]({ preventDefault: () => {} }, { relyingPartyId: site, accounts: [ALICE, BOB], frame }, () => {})
    await vi.waitFor(() => expect(showMessageBox).toHaveBeenCalledWith(window, expect.objectContaining({ message: expect.stringContaining(site) })))
  })
})

describe('accountLabel', () => {
  it('writes what the site gave on one short line, without control or direction characters', () => {
    expect(accountLabel({ credentialId: 'x', displayName: 'a‮b\n\tc', name: 'd'.repeat(200) }, 0)).toBe(`a b c — ${'d'.repeat(60)}`)
    expect(accountLabel({ credentialId: 'x', displayName: 'same', name: 'same' }, 0)).toBe('same')
    expect(accountLabel({ credentialId: 'x' }, 2)).toBe('Compte 3')
  })
})
