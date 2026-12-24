import { describe, expect, it } from 'vitest'
import {
  REMEMBERED_CERTIFICATES_MAX,
  certificateChoicesOf,
  certificatePickOf,
  certificateSiteOf,
  cleanRememberedCertificates,
  rememberedChoiceOf,
  remembersByDefault,
  withRememberedCertificate,
  withoutRememberedCertificate,
  type ClientCertRequest,
  type OfferedCertificate
} from './client-certificate'

const NOW = Date.UTC(2026, 11, 24)
const DAY = 86_400
const certificate = (fingerprint: string, over: Partial<OfferedCertificate> = {}): OfferedCertificate => ({
  fingerprint,
  subjectName: 'Ada',
  issuerName: 'CA',
  serialNumber: '0A',
  validStart: NOW / 1000 - DAY,
  validExpiry: NOW / 1000 + DAY,
  ...over
})
const expired = certificate('old', { validExpiry: NOW / 1000 - 1 })
const early = certificate('early', { validStart: NOW / 1000 + DAY })

const request = (canRemember = true): ClientCertRequest => ({ id: 'cert-1', site: 'intranet.example', canRemember, choices: certificateChoicesOf([expired, certificate('a'), early], NOW) })

describe('certificateSiteOf', () => {
  it('reads "host:port" as Electron names a server, without the port of https', () => {
    expect(certificateSiteOf('Intranet.Example:443')).toBe('intranet.example')
    expect(certificateSiteOf('intranet.example:8443')).toBe('intranet.example:8443')
    expect(certificateSiteOf('127.0.0.1:443')).toBe('127.0.0.1')
    expect(certificateSiteOf('[::1]:8443')).toBe('[::1]:8443')
  })

  it('names nothing for anything else', () => {
    for (const other of ['', 'intranet.example', 'https://intranet.example/', 'user@intranet.example:443', 'a b:443', `${'a'.repeat(300)}:443`]) expect(certificateSiteOf(other)).toBe('')
  })
})

describe('the lines of the sheet', () => {
  it('puts the certificates that can be chosen first and marks the others, each once', () => {
    const choices = certificateChoicesOf([expired, certificate('a'), early, certificate('a')], NOW)
    expect(choices.map((c) => [c.fingerprint, c.state])).toEqual([['a', 'valid'], ['old', 'expired'], ['early', 'early']])
  })

  it('takes nothing of a certificate but what it shows: not its PEM', () => {
    const [line] = certificateChoicesOf([{ ...certificate('a'), data: 'PEM' } as OfferedCertificate], NOW)
    expect(line).not.toHaveProperty('data')
  })

  it('ticks « sans redemander » for a single possible certificate only', () => {
    expect(remembersByDefault(certificateChoicesOf([certificate('a'), expired], NOW))).toBe(true)
    expect(remembersByDefault(certificateChoicesOf([certificate('a'), certificate('b')], NOW))).toBe(false)
    expect(remembersByDefault(certificateChoicesOf([expired], NOW))).toBe(false)
  })
})

describe('the answer of the sheet, read again', () => {
  it('takes a certificate that was offered and is valid', () => {
    expect(certificatePickOf(request(), 'a', true)).toMatchObject({ choice: { fingerprint: 'a' }, remember: true })
  })

  it('refuses one that was not offered, is expired or not valid yet', () => {
    for (const fingerprint of ['other', 'old', 'early', '', undefined, 3]) expect(certificatePickOf(request(), fingerprint, true)).toBeNull()
  })

  it('keeps nothing where the box is not offered, whatever the window sends', () => {
    expect(certificatePickOf(request(false), 'a', true)?.remember).toBe(false)
    expect(certificatePickOf(request(), 'a', 'yes')?.remember).toBe(false)
  })
})

describe('the choices kept « sans redemander »', () => {
  const entry = (site: string, fingerprint = 'a') => ({ site, fingerprint, name: 'Ada' })

  it('holds one certificate for a site, and no more sites than the limit', () => {
    expect(withRememberedCertificate([entry('x')], entry('x', 'b'))).toEqual([entry('x', 'b')])
    let list = [entry('first')]
    for (let i = 0; i < REMEMBERED_CERTIFICATES_MAX; i++) list = withRememberedCertificate(list, entry(`s${i}`))
    expect(list).toHaveLength(REMEMBERED_CERTIFICATES_MAX)
    expect(list.some((known) => known.site === 'first')).toBe(false)
  })

  it('takes no ill-formed entry, from the program or from a file', () => {
    const list = [entry('x')]
    for (const wrong of [null, {}, { site: '', fingerprint: 'a', name: '' }, { site: 'y', fingerprint: 3, name: '' }, { site: 'y', fingerprint: 'a', name: 'n'.repeat(201) }]) expect(withRememberedCertificate(list, wrong)).toBe(list)
    expect(cleanRememberedCertificates([entry('x'), { site: 'y' }, { ...entry('z'), pem: 'PEM' }])).toEqual([entry('x'), entry('z')])
    expect(cleanRememberedCertificates('x')).toEqual([])
  })

  it('forgets a site, and changes nothing for one it does not hold', () => {
    const list = [entry('x'), entry('y')]
    expect(withoutRememberedCertificate(list, 'x')).toEqual([entry('y')])
    expect(withoutRememberedCertificate(list, 'z')).toBe(list)
  })

  it('gives the kept certificate only when it is offered and still valid, for that site', () => {
    const choices = request().choices
    expect(rememberedChoiceOf([entry('intranet.example')], 'intranet.example', choices)?.fingerprint).toBe('a')
    expect(rememberedChoiceOf([entry('intranet.example')], 'other.example', choices)).toBeUndefined()
    expect(rememberedChoiceOf([entry('intranet.example', 'old')], 'intranet.example', choices)).toBeUndefined()
    expect(rememberedChoiceOf([entry('intranet.example', 'gone')], 'intranet.example', choices)).toBeUndefined()
  })
})
