// The certificate sheet (CertificateSheet.tsx), drawn with no window on a reading of each kind: a valid certificate, an expired one that was refused, one
// that was not seen, an address in http, a page of no server, a certificate that could not be read. The words are in the three languages; the sheet is a
// dialog that Escape closes, with a button that copies each fingerprint.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { CertificateInfo, CertificateReport } from '@shared/certificate-info'
import { frenchSpaces } from '@shared/french-typography'
import { elementsOf } from './render.test-support'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => undefined }) }))

import { CertificateView, type Reading } from './CertificateSheet'

const SHA = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':')
const ROOT_SHA = Array.from({ length: 32 }, () => 'AB').join(':')
const info: CertificateInfo = {
  commonName: 'exemple.test',
  organization: 'Exemple SA',
  names: ['exemple.test', 'www.exemple.test'],
  issuerName: 'Lucium Test Root',
  issuerOrganization: 'Lucium Test',
  validFrom: Date.UTC(2026, 0, 5, 8),
  validUntil: Date.UTC(2027, 0, 5, 8),
  serialNumber: '10:00',
  signatureAlgorithm: 'SHA-256 with RSA',
  publicKey: 'EC prime256v1',
  sha256: SHA,
  chain: [{ subject: 'exemple.test', issuer: 'Lucium Test Root', sha256: SHA }, { subject: 'Lucium Test Root', issuer: 'Lucium Test Root', sha256: ROOT_SHA }]
}
const read = (report: CertificateReport): Reading => ({ state: 'read', report })
/** The French text as the sheet writes it: a space before a colon is a fixed one. */
const fr = frenchSpaces
const NOW_INSIDE = Date.UTC(2026, 11, 15)

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }) })
  setLanguage('fr')
})
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

function view(reading: Reading, now = NOW_INSIDE, said: { text: string; failed: boolean } | null = null) {
  const copied: string[] = []
  const closed: number[] = []
  const props = { reading, said, now, onCopy: (hash: string) => void copied.push(hash), onClose: () => void closed.push(1) }
  return { markup: renderToStaticMarkup(createElement(CertificateView, props)), elements: elementsOf(createElement(CertificateView, props)), copied, closed }
}

describe('the certificate sheet', () => {
  it('shows a valid certificate: for whom, by whom, the dates, serial number, algorithm, key and fingerprint', () => {
    const { markup } = view(read({ state: 'valid', host: 'exemple.test', info }))
    for (const text of ['Certificat du site', fr('Ce certificat est valide : la connexion à exemple.test est sécurisée.'), 'Émis pour', 'exemple.test', 'Exemple SA', 'www.exemple.test', 'Émis par', 'Lucium Test Root', '10:00', 'SHA-256 with RSA', 'EC prime256v1', 'Empreinte SHA-256', SHA, 'Chaîne de certification', ROOT_SHA]) {
      expect(markup, text).toContain(text)
    }
    expect(markup).toMatch(/5 janvier 2026/)
    expect(markup).toMatch(/5 janvier 2027/)
    expect(markup).not.toContain('Expiré')
  })

  it('says a certificate is expired or not valid yet, beside the date that says so', () => {
    expect(view(read({ state: 'valid', host: 'exemple.test', info }), Date.UTC(2027, 5, 1)).markup).toContain('Expiré')
    expect(view(read({ state: 'valid', host: 'exemple.test', info }), Date.UTC(2025, 5, 1)).markup).toContain('Pas encore valide')
  })

  it('gives the reason of a refused certificate in plain words, with the certificate that was refused', () => {
    const { markup } = view(read({ state: 'invalid', host: 'exemple.test', error: 'ERR_CERT_DATE_INVALID', info }), Date.UTC(2027, 5, 1))
    expect(markup).toContain(fr('Ce certificat n’est pas de confiance : la connexion à exemple.test n’est pas sécurisée.'))
    expect(markup).toMatch(/expiré/)
    expect(markup).toContain(SHA)
  })

  it('says only the reason when the refused certificate was not seen', () => {
    const { markup } = view(read({ state: 'invalid', host: 'exemple.test', error: 'ERR_CERT_AUTHORITY_INVALID', info: null }))
    expect(markup).toContain(fr('Le certificat refusé n’a pas été conservé : seule la raison est connue.'))
    expect(markup).not.toContain('Empreinte SHA-256')
  })

  it('says an address in http has no certificate, a page of no server too, and a certificate that could not be read', () => {
    expect(view(read({ state: 'none', reason: 'http' })).markup).toContain(fr('Cette page est en HTTP : la connexion n’est pas sécurisée et aucun certificat n’est utilisé.'))
    expect(view(read({ state: 'none', reason: 'local' })).markup).toContain(fr('Cette page ne vient d’aucun serveur : elle n’a pas de certificat.'))
    expect(view(read({ state: 'none', reason: 'unavailable' })).markup).toContain('n’a pas pu être lu')
    expect(view({ state: 'failed' }).markup).toContain('Le certificat n’a pas pu être lu.')
    expect(view({ state: 'reading' }).markup).toContain('Lecture du certificat…')
  })

  it('is a dialog that has a name, closes with its button and with Escape, and has a copy button for the fingerprint of each certificate', () => {
    const { markup, elements, copied, closed } = view(read({ state: 'valid', host: 'exemple.test', info }))
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('aria-labelledby=')
    const close = elements.find((element) => element.type === 'button' && JSON.stringify(element.props['children']).includes('Fermer'))
    ;(close!.props['onClick'] as () => void)()
    expect(closed).toEqual([1])
    const form = elements.find((element) => element.type === 'form')!
    ;(form.props['onKeyDown'] as (event: unknown) => void)({ nativeEvent: { key: 'Escape', defaultPrevented: false }, preventDefault: () => undefined, stopPropagation: () => undefined })
    expect(closed).toHaveLength(2)
    const copies = elements.filter((element) => element.type === 'button' && String(element.props['aria-label'] ?? '').startsWith('Copier l’empreinte de'))
    expect(copies.map((button) => button.props['aria-label'])).toEqual(['Copier l’empreinte de exemple.test', 'Copier l’empreinte de exemple.test', 'Copier l’empreinte de Lucium Test Root'])
    ;(copies[2]!.props['onClick'] as () => void)()
    expect(copied).toEqual([ROOT_SHA])
  })

  it('says whether the fingerprint was copied, to a screen reader too', () => {
    expect(view(read({ state: 'valid', host: 'exemple.test', info }), NOW_INSIDE, { text: 'Empreinte copiée.', failed: false }).markup).toContain('aria-live="polite">Empreinte copiée.')
  })

  it('writes everything as text: a name with markup in it is escaped', () => {
    const { markup } = view(read({ state: 'valid', host: 'exemple.test', info: { ...info, commonName: '<img src=x onerror=alert(1)>' } }))
    expect(markup).not.toContain('<img')
    expect(markup).toContain('&lt;img')
  })

  it('is in English and in Spanish too', () => {
    setLanguage('en')
    expect(view(read({ state: 'valid', host: 'exemple.test', info })).markup).toContain('Issued to')
    expect(view(read({ state: 'none', reason: 'http' })).markup).toContain('This page uses HTTP')
    setLanguage('es')
    expect(view(read({ state: 'valid', host: 'exemple.test', info })).markup).toContain('Emitido para')
    expect(view(read({ state: 'none', reason: 'http' })).markup).toContain('Esta página usa HTTP')
  })
})
