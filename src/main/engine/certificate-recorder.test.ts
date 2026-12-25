// The recorder of the certificate verifications (certificate-recorder.ts). The first thing it must hold: it changes no verdict. It answers -3, Chromium's
// own, for every verification, inside the call, on the sessions of the profiles, of the private windows and of the containers alike.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ActiveTabGrants } from '@shared/extension-access'
import { FakeProfileSession, inertEngine, madeSessions } from '../profile-made.test-support'
import { recordCertificates, recordedCertificate, recordedVerification, RECORDED_HOSTS_MAX } from './certificate-recorder'

vi.mock('electron', async () => (await import('../profile-made.test-support')).profileElectron())
vi.mock('electron-chrome-extensions', async () => ({ ElectronChromeExtensions: (await import('../profile-made.test-support')).realLibrary() }))
vi.mock('electron-chrome-web-store', () => ({}))
const { ElectronEngine } = await import('./electron-engine')

type Proc = NonNullable<FakeProfileSession['verifyProc']>

interface Chain {
  data?: string
  issuerCert?: Chain
  [other: string]: unknown
}

const request = (hostname: string, errorCode = 0, validatedCertificate: Chain = { data: `PEM of ${hostname}` }) => ({ hostname, errorCode, validatedCertificate })

/** A session that keeps the proc it is given, and the proc as the network service calls it: what it answered, by the time the call returned. */
function listened(): { session: object; verify: (asked: unknown) => number[] } {
  let proc: Proc | null = null
  const session = { setCertificateVerifyProc: (given: Proc) => void (proc = given) }
  recordCertificates(session as never)
  return {
    session,
    verify: (asked) => {
      const answers: number[] = []
      proc!(asked, (result) => answers.push(result))
      return [...answers]
    }
  }
}

beforeEach(() => vi.restoreAllMocks())

describe('the verdict of a verification is Chromium’s own', () => {
  it('answers -3, once and inside the call, whatever Chromium found', () => {
    const { verify } = listened()
    // Accepted, wrong name, out of date, unknown authority, revoked, weak signature, a transparency or a pinning failure.
    for (const errorCode of [0, -200, -201, -202, -206, -208, -214, -150]) expect(verify(request('exemple.test', errorCode)), String(errorCode)).toEqual([-3])
  })

  it('still answers -3, and says it, when the certificate cannot be kept', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { session, verify } = listened()
    const broken = { hostname: 'exemple.test', errorCode: 0, get validatedCertificate(): Chain { throw new Error('gone') } }
    expect(verify(broken)).toEqual([-3])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be kept'), 'gone')
    expect(recordedCertificate(session, 'exemple.test')).toBeNull()
  })

  it('is left so on the sessions of the pages: a profile, a private window, a tab container', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    madeSessions.clear()
    // The three methods of the engine that make a session for pages, over an engine that does nothing else.
    const engine = Object.assign(Object.create(ElectronEngine.prototype) as object, inertEngine({ activeTabs: new ActiveTabGrants(), scopes: new Map(), containerScopes: new Map(), scopeCounter: 0, privateMedia: { install: () => undefined }, routeScope: () => undefined })) as unknown as {
      ensureProfile(id: string): unknown
      openEphemeral(windowId: string): unknown
      openContainer(containerId: string, windowId: string): unknown
    }
    engine.ensureProfile('rec')
    // A private session is in memory only, which the stand-in of a profile's session is not.
    madeSessions.set('ephemeral-1', Object.assign(new FakeProfileSession('ephemeral-1'), { isPersistent: () => false }))
    engine.openEphemeral('w1')
    engine.openContainer('bank', 'w1')
    expect([...madeSessions.keys()]).toEqual(['persist:profile-rec', 'ephemeral-1', 'persist:container-bank'])
    for (const [partition, made] of madeSessions) {
      const answers: number[] = []
      expect(made.verifyProc, partition).toBeTypeOf('function')
      made.verifyProc!(request('exemple.test', -202), (result) => answers.push(result))
      expect(answers, partition).toEqual([-3])
    }
  })
})

describe('what is kept of a verification', () => {
  it('gives the accepted certificate of a host, with its issuers and nothing else of Electron’s object', () => {
    const { session, verify } = listened()
    verify(request('Exemple.Test', 0, { data: 'leaf', subjectName: 'x', issuerCert: { data: 'root', subjectName: 'y' } }))
    expect(recordedCertificate(session, 'exemple.test')).toEqual({ data: 'leaf', issuerCert: { data: 'root' } })
    expect(recordedCertificate(session, 'autre.test')).toBeNull()
  })

  it('gives nothing for a certificate Chromium refused, and does not let a refusal replace an accepted one', () => {
    const { session, verify } = listened()
    verify(request('refuse.test', -202))
    expect(recordedCertificate(session, 'refuse.test')).toBeNull()
    expect(recordedVerification(session, 'refuse.test')?.errorCode).toBe(-202)
    verify(request('exemple.test', 0, { data: 'good' }))
    verify(request('exemple.test', -201, { data: 'out of date' }))
    expect(recordedCertificate(session, 'exemple.test')).toEqual({ data: 'good' })
    verify(request('exemple.test', 0, { data: 'good' }))
    expect(recordedCertificate(session, 'exemple.test')).toEqual({ data: 'good' })
  })

  it('gives none for a host that answered with two accepted certificates (two ports): which one a page came over is unknown', () => {
    const { session, verify } = listened()
    verify(request('exemple.test', 0, { data: 'port 443' }))
    verify(request('exemple.test', 0, { data: 'port 8443' }))
    expect(recordedCertificate(session, 'exemple.test')).toBeNull()
    // It stays unknown, whatever comes after.
    verify(request('exemple.test', 0, { data: 'port 8443' }))
    verify(request('exemple.test', -201, { data: 'out of date' }))
    expect(recordedCertificate(session, 'exemple.test')).toBeNull()
  })

  it('keeps each session to itself, and finds an IPv6 address written with its brackets', () => {
    const one = listened()
    const other = listened()
    one.verify(request('::1'))
    expect(recordedCertificate(one.session, '[::1]')).not.toBeNull()
    expect(recordedCertificate(other.session, '[::1]')).toBeNull()
  })

  it('is bounded: the host neither seen nor read for the longest goes first', () => {
    const { session, verify } = listened()
    verify(request('lu.test'))
    verify(request('oublie.test'))
    for (let i = 0; i < RECORDED_HOSTS_MAX - 2; i++) verify(request(`h${i}.test`))
    expect(recordedCertificate(session, 'lu.test')).not.toBeNull()
    verify(request('de-trop.test'))
    expect(recordedCertificate(session, 'oublie.test')).toBeNull()
    expect(recordedCertificate(session, 'lu.test')).not.toBeNull()
  })
})
