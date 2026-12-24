import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CertificateVerdict, OfferedCertificate } from '@shared/client-certificate'
import { setLanguage } from '@shared/i18n'
import { CERTIFICATE_NOTICES_MAX, CERTIFICATE_NOTICE_MS, clientCertificateNotice, watchClientCertificates, type CertificateDesk } from './certificates'

const certificate = (fingerprint: string): OfferedCertificate => ({ fingerprint, subjectName: fingerprint, issuerName: 'CA', serialNumber: '1', validStart: 0, validExpiry: 4_000_000_000 })
const CERTIFICATES = [certificate('one'), certificate('two')]
/** The web contents of a page, as Electron names it: its session tells apart the normal, private and container contexts. */
const page = (session: object = {}) => ({ id: 1, session })

function setup(answer: CertificateVerdict | null | (() => Promise<CertificateVerdict> | null) = 'none') {
  const desk = {
    ask: vi.fn<CertificateDesk['ask']>(typeof answer === 'function' ? answer : () => (answer === null ? null : Promise.resolve(answer))),
    tell: vi.fn<CertificateDesk['tell']>(() => true)
  }
  const host = new EventEmitter()
  watchClientCertificates(host, desk)
  return { desk, host }
}

/** One request, as Electron emits it: the server is "host:port", never an address. */
function request(host: EventEmitter, contents: unknown, server = 'intranet.example:443', certificates = CERTIFICATES) {
  const event = { preventDefault: vi.fn() }
  const callback = vi.fn()
  host.emit('select-client-certificate', event, contents, server, certificates, callback)
  return { event, callback }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('a server asks for a client certificate', () => {
  it('stops Electron from presenting the first certificate of the keychain, and presents nothing before the user answered', async () => {
    const { host, desk } = setup(() => new Promise(() => undefined))
    const { event, callback } = request(host, page())
    await settle()
    expect(event.preventDefault).toHaveBeenCalledTimes(1)
    expect(desk.ask).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'intranet.example', CERTIFICATES, expect.any(AbortSignal))
    expect(callback).not.toHaveBeenCalled()
  })

  it('presents the certificate the user chose, and it alone', async () => {
    const { host } = setup({ fingerprint: 'two' })
    const { callback } = request(host, page())
    await settle()
    expect(callback).toHaveBeenCalledExactlyOnceWith(CERTIFICATES[1])
  })

  it('presents none after « Ne pas envoyer », and does not ask again about that server in that session', async () => {
    const { host, desk } = setup('none')
    const session = {}
    const first = request(host, page(session))
    await settle()
    const again = request(host, page(session))
    await settle()
    expect(first.callback).toHaveBeenCalledExactlyOnceWith()
    expect(again.callback).toHaveBeenCalledExactlyOnceWith()
    expect(desk.ask).toHaveBeenCalledTimes(1)
    // Another server, and another session (a private window, a container), ask their own question.
    request(host, page(session), 'other.example:443')
    request(host, page())
    await settle()
    expect(desk.ask).toHaveBeenCalledTimes(3)
  })

  it('says nothing to the server when the page went before an answer: the next page is asked', async () => {
    const { host, desk } = setup('gone')
    const session = {}
    const { callback } = request(host, page(session))
    await settle()
    expect(callback).not.toHaveBeenCalled()
    request(host, page(session))
    await settle()
    expect(desk.ask).toHaveBeenCalledTimes(2)
  })

  it('asks once for the requests of one page that arrive together, and gives each the answer', async () => {
    let decide!: (verdict: CertificateVerdict) => void
    const { host, desk } = setup(() => new Promise((resolve) => (decide = resolve)))
    const contents = page()
    const first = request(host, contents)
    const second = request(host, contents)
    await settle()
    decide({ fingerprint: 'one' })
    await settle()
    expect(desk.ask).toHaveBeenCalledTimes(1)
    expect(first.callback).toHaveBeenCalledExactlyOnceWith(CERTIFICATES[0])
    expect(second.callback).toHaveBeenCalledExactlyOnceWith(CERTIFICATES[0])
  })

  // The sheet of a page is shown only while its tab is on screen: the page in front must not wait for the question of a tab behind it.
  it('asks for each page of a site, and the answer to one answers the others, whose sheets are withdrawn', async () => {
    const decide: ((verdict: CertificateVerdict) => void)[] = []
    const { host, desk } = setup(() => new Promise((resolve) => decide.push(resolve)))
    const session = {}
    const behind = request(host, page(session))
    const front = request(host, page(session))
    await settle()
    expect(desk.ask).toHaveBeenCalledTimes(2)
    decide[1]!({ fingerprint: 'one' })
    await settle()
    expect(front.callback).toHaveBeenCalledExactlyOnceWith(CERTIFICATES[0])
    expect(behind.callback).toHaveBeenCalledExactlyOnceWith(CERTIFICATES[0])
    expect(desk.ask.mock.calls.map((call) => call[3]!.aborted)).toEqual([true, false])
    // The withdrawn sheet then says 'gone': nothing more is answered.
    decide[0]!('gone')
    await settle()
    expect(behind.callback).toHaveBeenCalledTimes(1)
  })

  it('asks for the second page when the first one of a shared question went away', async () => {
    const answers: CertificateVerdict[] = ['gone', { fingerprint: 'one' }]
    const { host, desk } = setup(() => Promise.resolve(answers.shift()!))
    const session = {}
    const first = request(host, page(session))
    const second = request(host, page(session))
    await settle()
    expect(desk.ask).toHaveBeenCalledTimes(2)
    expect(first.callback).not.toHaveBeenCalled()
    expect(second.callback).toHaveBeenCalledExactlyOnceWith(CERTIFICATES[0])
  })

  it('presents none, at once, for a request no page made', () => {
    const { host, desk } = setup({ fingerprint: 'one' })
    const { callback } = request(host, null)
    expect(callback).toHaveBeenCalledExactlyOnceWith()
    expect(desk.ask).not.toHaveBeenCalled()
  })

  it('presents none for a server name it cannot read', () => {
    const { host, desk } = setup({ fingerprint: 'one' })
    const { callback } = request(host, page(), 'not a server')
    expect(callback).toHaveBeenCalledExactlyOnceWith()
    expect(desk.ask).not.toHaveBeenCalled()
    expect(desk.tell).not.toHaveBeenCalled()
  })

  it('presents none when nothing is wired to ask', () => {
    const host = new EventEmitter()
    watchClientCertificates(host)
    expect(request(host, page()).callback).toHaveBeenCalledExactlyOnceWith()
  })

  it('presents none when the question fails, and the journal says why', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { host } = setup(() => Promise.reject(new Error('the window is gone')))
    const { callback } = request(host, page())
    await settle()
    expect(callback).toHaveBeenCalledExactlyOnceWith()
    expect(error).toHaveBeenCalledExactlyOnceWith('[certificates] the question of a client certificate failed, none is presented:', 'the window is gone')
  })

  it('keeps the name of the server out of the journal', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const { host } = setup('none')
    request(host, page())
    await settle()
    expect(JSON.stringify(info.mock.calls)).not.toContain('intranet')
  })
})

describe('where no sheet can be shown', () => {
  it('presents none and says it once for a server, with the port when it is not the one of https', async () => {
    const { host, desk } = setup(null)
    const contents = page()
    for (const server of ['intranet.example:443', 'intranet.example:443', 'intranet.example:8443']) {
      const { callback } = request(host, contents, server)
      await settle()
      expect(callback).toHaveBeenCalledExactlyOnceWith()
    }
    expect(desk.tell.mock.calls.map((call) => call[1])).toEqual(['intranet.example', 'intranet.example:8443'])
  })

  it('stops after a number of servers: a page that asks under many names does not fill the window with notices', async () => {
    const { host, desk } = setup(null)
    const contents = page()
    for (let i = 0; i < CERTIFICATE_NOTICES_MAX + 20; i++) request(host, contents, `h${i}.example:443`)
    await settle()
    expect(desk.tell).toHaveBeenCalledTimes(CERTIFICATE_NOTICES_MAX)
  })

  it('writes in the journal that the user could not be told, and tells for the next page that asks', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { host, desk } = setup()
    desk.tell.mockReturnValueOnce(false)
    request(host, null)
    expect(error).toHaveBeenCalledExactlyOnceWith('[certificates] could not tell the user that no client certificate was presented: no window shows the page that asked')
    request(host, null)
    expect(desk.tell).toHaveBeenCalledTimes(2)
  })

  it('still answers when the notice itself fails, and the journal says why', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { host, desk } = setup()
    desk.tell.mockImplementation(() => {
      throw new Error('the window is gone')
    })
    expect(request(host, null).callback).toHaveBeenCalledExactlyOnceWith()
    expect(error).toHaveBeenCalledWith('[certificates] the notice of a refused client certificate failed:', 'the window is gone')
  })

  it('has a sentence that names the site, says that none is presented and that the site may fail, in the three languages', () => {
    setLanguage('fr')
    // The catalogue ties the colon to its word with a space that does not break: the sentence is compared with plain spaces.
    expect(clientCertificateNotice('intranet.example').replace(/[\u00a0\u202f]/g, ' ')).toBe('intranet.example demande un certificat pour vous identifier. Lucium n’en présente aucun : la connexion à ce site peut échouer.')
    setLanguage('en')
    expect(clientCertificateNotice('intranet.example')).toBe('intranet.example is asking for a certificate to identify you. Lucium presents none: the connection to this site may fail.')
    setLanguage('es')
    expect(clientCertificateNotice('intranet.example')).toContain('intranet.example')
    setLanguage('fr')
    // Long enough to be read: it explains a page that failed.
    expect(CERTIFICATE_NOTICE_MS).toBeGreaterThanOrEqual(8000)
  })
})
