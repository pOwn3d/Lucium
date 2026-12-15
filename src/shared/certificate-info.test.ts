// The facts of a certificate as the sheet reads them (certificate-info.ts, certificate-text.ts): a report read again from what crossed the channel,
// the validity at a moment, the names a certificate is valid for, the dates as each language writes them.

import { afterEach, describe, expect, it } from 'vitest'
import { certificateNames, formatHex, parseCertificateReport, validityOf } from './certificate-info'
import { certificateErrorReason, formatCertificateDate } from './certificate-text'
import { setLanguage } from './i18n'

const SHA = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':')
const info = { commonName: 'exemple.test', organization: 'Exemple SA', names: ['exemple.test'], issuerName: 'CA', issuerOrganization: 'Org', validFrom: 1_000, validUntil: 2_000, serialNumber: '10:00', signatureAlgorithm: 'SHA-256 with RSA', publicKey: 'RSA 2048', sha256: SHA, chain: [{ subject: 'a', issuer: 'b', sha256: SHA }] }

afterEach(() => setLanguage('fr'))

describe('hex digits', () => {
  it('are written as upper-case pairs separated by colons, whatever way they came', () => {
    expect(formatHex('ab12')).toBe('AB:12')
    expect(formatHex('ab:12-ff 00')).toBe('AB:12:FF:00')
    expect(formatHex('')).toBe('')
    expect(formatHex('abc')).toBe('')
    expect(formatHex('zz')).toBe('')
    expect(formatHex(12)).toBe('')
  })
})

describe('a report read again', () => {
  it('keeps a valid report, a refused one with or without its certificate, and each reason of there being none', () => {
    expect(parseCertificateReport({ state: 'valid', host: 'exemple.test', info })).toEqual({ state: 'valid', host: 'exemple.test', info })
    expect(parseCertificateReport({ state: 'invalid', host: 'exemple.test', error: 'ERR_CERT_DATE_INVALID', info })).toMatchObject({ state: 'invalid', error: 'ERR_CERT_DATE_INVALID' })
    expect(parseCertificateReport({ state: 'invalid', host: 'exemple.test', error: 'ERR_CERT_DATE_INVALID', info: null })).toEqual({ state: 'invalid', host: 'exemple.test', error: 'ERR_CERT_DATE_INVALID', info: null })
    for (const reason of ['http', 'local', 'unavailable']) expect(parseCertificateReport({ state: 'none', reason })).toEqual({ state: 'none', reason })
  })

  it('refuses what is not a report: a state or a reason that does not exist, a valid one without a certificate, an error name that is not one', () => {
    for (const value of [null, 'x', 3, {}, { state: 'none' }, { state: 'none', reason: 'autre' }, { state: 'valid', host: 'x' }, { state: 'valid', host: 'x', info: null }, { state: 'invalid', host: 'x', error: 'pas un nom', info: null }, { state: 'invalid', host: 'x', error: 'ERR_cert', info: null }]) {
      expect(parseCertificateReport(value), JSON.stringify(value)).toBeNull()
    }
  })

  it('refuses a certificate whose fingerprint or dates are not what they should be', () => {
    for (const bad of [{ ...info, sha256: 'AB' + 'x' }, { ...info, sha256: '' }, { ...info, validFrom: 'hier' }, { ...info, validUntil: Number.NaN }, { ...info, validUntil: Infinity }]) {
      expect(parseCertificateReport({ state: 'valid', host: 'x', info: bad })).toBeNull()
    }
  })

  it('cuts the texts, strips control characters and bounds the lists: a certificate is written by the server', () => {
    const wild = parseCertificateReport({ state: 'valid', host: 'x', info: { ...info, commonName: `a\u0000b\n${'c'.repeat(1000)}`, names: Array.from({ length: 200 }, (_, i) => `n${i}`), chain: Array.from({ length: 40 }, () => ({ subject: 's', issuer: 'i', sha256: SHA })) } })
    const read = wild!.state === 'valid' ? wild!.info : null
    expect(read!.commonName).toHaveLength(300)
    expect(read!.commonName).not.toMatch(/\p{Cc}/u)
    expect(read!.names).toHaveLength(50)
    expect(read!.chain).toHaveLength(10)
  })

  it('leaves a link of the chain out when its fingerprint is not one', () => {
    const read = parseCertificateReport({ state: 'valid', host: 'x', info: { ...info, chain: [{ subject: 'a', issuer: 'b', sha256: 'non' }, null, 'x', { subject: 'c', issuer: 'd', sha256: SHA }] } })
    expect(read!.state === 'valid' && read!.info.chain).toEqual([{ subject: 'c', issuer: 'd', sha256: SHA }])
  })
})

describe('the validity', () => {
  it('is before, within or after the dates, the ends included', () => {
    expect(validityOf(info, 999)).toBe('not-yet')
    expect(validityOf(info, 1_000)).toBe('valid')
    expect(validityOf(info, 2_000)).toBe('valid')
    expect(validityOf(info, 2_001)).toBe('expired')
  })
})

describe('the names', () => {
  it('put the common name first when the alternative names leave it out, and never twice', () => {
    expect(certificateNames({ commonName: 'a.test', names: ['b.test'] })).toEqual(['a.test', 'b.test'])
    expect(certificateNames({ commonName: 'a.test', names: ['a.test', 'b.test'] })).toEqual(['a.test', 'b.test'])
    expect(certificateNames({ commonName: '', names: ['b.test'] })).toEqual(['b.test'])
  })
})

describe('the words', () => {
  it('write a date the way each language does, in the time zone given', () => {
    const at = Date.UTC(2026, 0, 5, 8, 30)
    setLanguage('fr')
    expect(formatCertificateDate(at, 'UTC')).toMatch(/5 janvier 2026/)
    setLanguage('en')
    expect(formatCertificateDate(at, 'UTC')).toMatch(/5 January 2026/)
    setLanguage('es')
    expect(formatCertificateDate(at, 'UTC')).toMatch(/5 de enero de 2026/)
  })

  it('give the reason of an error in plain words, and a default for one that is not known', () => {
    setLanguage('fr')
    expect(certificateErrorReason('ERR_CERT_DATE_INVALID')).toMatch(/expiré/)
    expect(certificateErrorReason('ERR_CERT_NOUVELLE')).not.toBe('')
  })
})
