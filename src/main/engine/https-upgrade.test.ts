import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpsUpgrades, type UpgradeTarget } from './https-upgrade'

const PAGE = 7
const HTTP = 'http://exemple.fr/p?a=1'
const HTTPS = 'https://exemple.fr/p?a=1'

function target(patch: Partial<UpgradeTarget> = {}): UpgradeTarget & { navigated: string[]; hosts: string[]; stopped: number } {
  const state = { navigated: [] as string[], hosts: [] as string[], stopped: 0 }
  return Object.assign(state, {
    navigate: (url: string) => void state.navigated.push(url),
    isLoading: () => true,
    stop: () => void state.stopped++,
    fellBack: (host: string) => void state.hosts.push(host),
    ...patch
  })
}

describe('HttpsUpgrades', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('upgrades the address of a page it knows, and leaves the others', () => {
    const upgrades = new HttpsUpgrades()
    expect(upgrades.upgrade(PAGE, HTTP)).toBeNull()
    upgrades.attach(PAGE, target())
    expect(upgrades.upgrade(PAGE, HTTP)).toBe(HTTPS)
    expect(upgrades.upgrade(PAGE, 'http://localhost/')).toBeNull()
  })

  it('goes back to the http address when the upgraded load fails, once, telling the page', () => {
    const upgrades = new HttpsUpgrades()
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    expect(upgrades.failed(PAGE, HTTPS, -102)).toEqual({ kind: 'fell-back' })
    expect(page.navigated).toEqual([HTTP])
    expect(page.hosts).toEqual(['exemple.fr'])
    // The http load that follows goes through as it is; the next time round the site is tried over https again.
    expect(upgrades.upgrade(PAGE, HTTP)).toBeNull()
    upgrades.committed(PAGE)
    expect(upgrades.upgrade(PAGE, HTTP)).toBe(HTTPS)
  })

  // Someone on the way can make the https attempt fail with any certificate; that is never a reason to serve the page in clear.
  it('never goes back to http by itself for a certificate that is not valid: the error page offers the http address instead', () => {
    const upgrades = new HttpsUpgrades()
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    expect(upgrades.failed(PAGE, HTTPS, -202, true)).toEqual({ kind: 'refused', http: HTTP })
    expect(page.navigated).toEqual([])
    expect(page.hosts).toEqual([])
    // Nor later, when the delay of the upgrade would have run out.
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([])
  })

  it('goes to the http address on the user\'s click, once, without upgrading it and without a notice', () => {
    const upgrades = new HttpsUpgrades()
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    upgrades.failed(PAGE, HTTPS, -202, true)
    upgrades.committed(PAGE)
    upgrades.continueOverHttp(PAGE, HTTP)
    expect(page.navigated).toEqual([HTTP])
    expect(page.hosts).toEqual([])
    expect(upgrades.upgrade(PAGE, HTTP)).toBeNull()
    upgrades.committed(PAGE)
    expect(upgrades.upgrade(PAGE, HTTP)).toBe(HTTPS)
  })

  it('opens only an http address on that click, and only for a page it knows', () => {
    const upgrades = new HttpsUpgrades()
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.continueOverHttp(PAGE, 'https://exemple.fr/')
    upgrades.continueOverHttp(PAGE, 'javascript:alert(1)')
    upgrades.continueOverHttp(8, HTTP)
    expect(page.navigated).toEqual([])
  })

  it('does not loop when a site sends https visitors back to http', () => {
    const upgrades = new HttpsUpgrades()
    upgrades.attach(PAGE, target())
    upgrades.navigationStarted(PAGE, HTTP)
    expect(upgrades.upgrade(PAGE, HTTP)).toBe(HTTPS)
    // https://exemple.fr redirects to http://exemple.fr/p?a=1 : the same address comes back to the hook within one navigation.
    expect(upgrades.upgrade(PAGE, HTTP)).toBeNull()
  })

  it('starts the guard over with a new navigation', () => {
    const upgrades = new HttpsUpgrades()
    upgrades.attach(PAGE, target())
    expect(upgrades.upgrade(PAGE, HTTP)).toBe(HTTPS)
    upgrades.navigationStarted(PAGE, HTTP)
    expect(upgrades.upgrade(PAGE, HTTP)).toBe(HTTPS)
  })

  it('falls back when the site does not start answering within the delay', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    vi.advanceTimersByTime(4999)
    expect(page.navigated).toEqual([])
    vi.advanceTimersByTime(2)
    expect(page.stopped).toBe(1)
    expect(page.navigated).toEqual([HTTP])
    expect(page.hosts).toEqual(['exemple.fr'])
  })

  it('does not fall back once the page committed', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    upgrades.committed(PAGE)
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([])
    expect(upgrades.pendingCount()).toBe(0)
  })

  it('does not fall back when the page is no longer loading (a download, a navigation that ended)', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target({ isLoading: () => false })
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([])
    expect(page.stopped).toBe(0)
  })

  it('drops the upgrade when the user went somewhere else meanwhile', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    upgrades.navigationStarted(PAGE, 'https://autre.fr/')
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([])
    expect(upgrades.failed(PAGE, HTTPS, -102)).toEqual({ kind: 'none' })
  })

  it('does not treat a cancelled load as a failure of the site', () => {
    const upgrades = new HttpsUpgrades()
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    expect(upgrades.failed(PAGE, HTTPS, -3)).toEqual({ kind: 'none' })
    expect(page.navigated).toEqual([])
  })

  it('does not fall back for a failure on another host', () => {
    const upgrades = new HttpsUpgrades()
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    expect(upgrades.failed(PAGE, 'https://autre.fr/', -105)).toEqual({ kind: 'none' })
    expect(page.navigated).toEqual([])
  })

  it('keeps the pages apart', () => {
    const upgrades = new HttpsUpgrades()
    const a = target()
    const b = target()
    upgrades.attach(1, a)
    upgrades.attach(2, b)
    upgrades.upgrade(1, HTTP)
    expect(upgrades.failed(2, HTTPS, -102)).toEqual({ kind: 'none' })
    expect(b.navigated).toEqual([])
    expect(upgrades.failed(1, HTTPS, -102)).toEqual({ kind: 'fell-back' })
    expect(a.navigated).toEqual([HTTP])
  })

  // The login panel waits for a person: the delay of the upgrade must not send the page, and the password with it, to http meanwhile.
  it('does not fall back once the server asked for a login over https, whatever the time the answer takes', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    upgrades.loginAsked(PAGE, HTTPS)
    vi.advanceTimersByTime(60_000)
    expect(page.stopped).toBe(0)
    expect(page.navigated).toEqual([])
    expect(page.hosts).toEqual([])
    expect(upgrades.pendingCount()).toBe(0)
  })

  it('counts the login of the address the navigation was redirected to', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    upgrades.loginAsked(PAGE, 'https://www.exemple.fr/', 'https://www.exemple.fr/')
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([])
  })

  it('still falls back after a login asked by another host, or over http, or of another page', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    upgrades.loginAsked(PAGE, 'https://autre.fr/')
    upgrades.loginAsked(PAGE, 'https://autre.fr/', 'https://www.exemple.fr/')
    upgrades.loginAsked(PAGE, 'http://exemple.fr/p?a=1')
    upgrades.loginAsked(8, HTTPS)
    vi.advanceTimersByTime(5000)
    expect(page.navigated).toEqual([HTTP])
  })

  it('does not go back to http for a failure that follows the login (cancelled, certificate refused)', () => {
    for (const [code, certificate] of [[-379, false], [-102, false], [-202, true]] as const) {
      const upgrades = new HttpsUpgrades(5000)
      const page = target()
      upgrades.attach(PAGE, page)
      upgrades.upgrade(PAGE, HTTP)
      upgrades.loginAsked(PAGE, HTTPS)
      expect(upgrades.failed(PAGE, HTTPS, code, certificate)).toEqual({ kind: 'none' })
      vi.advanceTimersByTime(60_000)
      expect(page.navigated).toEqual([])
    }
  })

  it('leaves an upgrade of « HTTPS seul » as it is when a login is asked: its failure still shows the warning', () => {
    const upgrades = new HttpsUpgrades()
    upgrades.attach(PAGE, target())
    upgrades.onlyVerdict(PAGE, HTTP, [])
    upgrades.loginAsked(PAGE, HTTPS)
    expect(upgrades.failed(PAGE, HTTPS, -102)).toEqual({ kind: 'refused', http: HTTP, only: true })
  })

  // A proxy asks for its login before the site has said anything: the delay must not send the page to http under the question.
  it('ne revient pas en http pendant la question du proxy', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    vi.advanceTimersByTime(4000)
    upgrades.suspend(PAGE)
    vi.advanceTimersByTime(60_000)
    expect(page.stopped).toBe(0)
    expect(page.navigated).toEqual([])
    expect(upgrades.pendingCount()).toBe(1)
  })

  it('relance le délai à la réponse, en entier', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    vi.advanceTimersByTime(4000)
    const answered = upgrades.suspend(PAGE)
    vi.advanceTimersByTime(60_000)
    answered()
    vi.advanceTimersByTime(4999)
    expect(page.navigated).toEqual([])
    vi.advanceTimersByTime(2)
    expect(page.navigated).toEqual([HTTP])
  })

  it('waits for the last of several questions', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    const first = upgrades.suspend(PAGE)
    const second = upgrades.suspend(PAGE)
    first()
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([])
    second()
    vi.advanceTimersByTime(5000)
    expect(page.navigated).toEqual([HTTP])
  })

  it('a cancelled question leaves the failure as it was: back to http', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    upgrades.suspend(PAGE)()
    expect(upgrades.failed(PAGE, HTTPS, -111)).toEqual({ kind: 'fell-back' })
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([HTTP])
  })

  it('does not touch the upgrade that replaced the one a question was asked during', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    const late = upgrades.suspend(PAGE)
    upgrades.navigationStarted(PAGE, 'http://autre.fr/')
    upgrades.upgrade(PAGE, 'http://autre.fr/')
    upgrades.suspend(PAGE)
    late()
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([])
  })

  it('has no delay to suspend or start in « HTTPS seul »', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.onlyVerdict(PAGE, HTTP, [])
    upgrades.suspend(PAGE)()
    vi.advanceTimersByTime(60_000)
    expect(page.stopped).toBe(0)
    expect(page.navigated).toEqual([])
  })

  it('forgets a page that went away, timer included', () => {
    const upgrades = new HttpsUpgrades(5000)
    const page = target()
    upgrades.attach(PAGE, page)
    upgrades.upgrade(PAGE, HTTP)
    upgrades.detach(PAGE)
    vi.advanceTimersByTime(60_000)
    expect(page.navigated).toEqual([])
    expect(upgrades.upgrade(PAGE, HTTP)).toBeNull()
  })
})
