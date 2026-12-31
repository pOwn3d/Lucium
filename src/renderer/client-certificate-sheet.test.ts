// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { certificateChoicesOf, type ClientCertRequest, type OfferedCertificate } from '@shared/client-certificate'
import { t } from '@shared/i18n'
import { ClientCertificateSheet } from './ClientCertificateSheet'

const answer = vi.hoisted(() => vi.fn())
vi.mock('./api', () => ({ api: () => ({ answerClientCertificate: answer, tooltip: () => undefined }) }))

const offered = (fingerprint: string, validExpiry = 4_000_000_000): OfferedCertificate => ({ fingerprint, subjectName: `<${fingerprint}>`, issuerName: 'CA', serialNumber: '1', validStart: 0, validExpiry })
const drawn = (certificates: OfferedCertificate[], canRemember = true): string => {
  const request: ClientCertRequest = { id: 'cert-1', site: 'intranet.example', canRemember, choices: certificateChoicesOf(certificates, Date.now()) }
  return renderToStaticMarkup(createElement(ClientCertificateSheet, { request }))
}

describe('the certificate sheet as drawn', () => {
  it('names the site, writes the certificates as text and ticks the box for a single one', () => {
    const html = drawn([offered('one'), offered('old', 1)])
    expect(html).toContain('intranet.example')
    expect(html).toContain('&lt;one&gt;')
    expect(html).toMatch(/type="checkbox" checked=""/)
    // The expired one cannot be chosen.
    expect(html.match(/<input[^>]*disabled=""/g)).toHaveLength(1)
  })

  it('writes the dates of the certificate, which Electron gives in seconds', () => {
    const at = (year: number): number => Date.UTC(year, 5, 15, 12) / 1000
    expect(drawn([offered('one', at(2031))])).toContain('expire le 15 juin 2031')
    expect(drawn([{ ...offered('one', at(2041)), validStart: at(2040) }])).toContain('15 juin 2040')
  })

  it.each(['', undefined])('says that the issuer is unknown when the certificate names none (%j)', (issuerName) => {
    const html = drawn([{ ...offered('one'), issuerName } as OfferedCertificate])
    expect(html).toContain('émetteur inconnu · ')
    expect(html).not.toContain('émis par')
    expect(html).not.toContain('undefined')
  })

  // The sheet takes the keyboard when it opens: without this mark its focus falls on the last button of the foot, « Continuer ».
  it('opens with the focus on « Ne pas envoyer », so that a key typed as it appears sends no certificate', () => {
    const marked = [...drawn([offered('one')]).matchAll(/<button[^>]*data-autofocus="true"[^>]*>([^<]*)<\/button>/g)].map((match) => match[1])
    expect(marked).toEqual([t('certificates.ne-pas-envoyer')])
  })

  // What is kept is kept for the site, whatever the profile: said where it is asked.
  it('says under the box that the choice holds for every profile, and says nothing where nothing is kept', () => {
    expect(drawn([offered('one')])).toContain(t('certificates.vaut-pour-tous-les-profils'))
    expect(t('certificates.vaut-pour-tous-les-profils')).toContain('profils')
    expect(drawn([offered('one')], false)).not.toContain('profils')
  })

  it('leaves the box unticked with several certificates, and draws none where nothing may be kept', () => {
    expect(drawn([offered('one'), offered('two')])).not.toMatch(/type="checkbox" checked/)
    expect(drawn([offered('one')], false)).not.toContain('type="checkbox"')
  })
})

describe('the certificate sheet, mounted', () => {
  let host: HTMLElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    answer.mockClear()
    host = document.body.appendChild(document.createElement('div'))
    root = createRoot(host)
    const request: ClientCertRequest = { id: 'cert-1', site: 'intranet.example', canRemember: true, choices: certificateChoicesOf([offered('one')], Date.now()) }
    act(() => root.render(createElement(ClientCertificateSheet, { request })))
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
  })

  const button = (label: string): HTMLElement => [...host.querySelectorAll('button')].find((b) => b.textContent === label)!

  // Return and space press the focused button: what has the focus is what they answer.
  it('gives the keyboard to « Ne pas envoyer », which sends nothing', () => {
    expect(document.activeElement).toBe(button(t('certificates.ne-pas-envoyer')))
    act(() => (document.activeElement as HTMLElement).click())
    expect(answer.mock.calls).toEqual([['cert-1', null, false]])
  })

  it('takes Escape as « Ne pas envoyer »', () => {
    act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(answer.mock.calls).toEqual([['cert-1', null, false]])
  })

  it('presents the certificate on « Continuer »', () => {
    act(() => button(t('certificates.continuer')).click())
    expect(answer.mock.calls).toEqual([['cert-1', 'one', true]])
  })
})
