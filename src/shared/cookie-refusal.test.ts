// @vitest-environment happy-dom
// The refusal of a cookie banner in a page: what is clicked, what is never clicked, and what is said of it. The first cases read the local
// trial pages of compat/cookie-banner-pages, the same a person opens in the application.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CMP_RULES, forgetAnswers, isBannerState, isBannerTask, REFUSABLE_CMP_HOSTS, saysRefusal, watchBanner, type BannerPage, type BannerState } from './cookie-refusal'
import { consentWallCss, COOKIE_BANNER_HOSTS, hostIn } from './blocker'

interface Harness {
  page: BannerPage
  reports: BannerState[]
  clicks: string[]
  forgotten: string[]
  run(task?: 'refuse' | 'hide'): void
}

/** A page whose clock is a queue, run until nothing is waiting. */
function harness(cookies: () => string = () => '', stored: Record<string, string> = {}): Harness {
  const queue: Array<() => void> = []
  const reports: BannerState[] = []
  const clicks: string[] = []
  const forgotten: string[] = []
  const page: BannerPage = {
    document,
    cookies,
    stored: (key) => stored[key] ?? null,
    forgetCookie: (name) => void forgotten.push(`cookie:${name}`),
    forgetStored: (key) => void forgotten.push(`storage:${key}`),
    later: (run) => void queue.push(run)
  }
  document.addEventListener('click', (event) => clicks.push((event.target as HTMLElement).id || (event.target as HTMLElement).className))
  return {
    page,
    reports,
    clicks,
    forgotten,
    run: (task = 'refuse') => {
      watchBanner(page, task, (state) => reports.push(state))
      for (let turn = 0; queue.length > 0; turn++) {
        expect(turn).toBeLessThan(100)
        queue.shift()!()
      }
    }
  }
}

const trialPage = (name: string): void => {
  const html = readFileSync(join(__dirname, '..', '..', 'compat', 'cookie-banner-pages', `${name}.html`), 'utf8')
  document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script>'))
}

const banner = (buttons: string, attributes = ''): void => {
  document.body.innerHTML = `<div id="onetrust-banner-sdk" ${attributes}>${buttons}</div>`
}

const reject = (label: string, extra = ''): string => `<button id="onetrust-reject-all-handler" ${extra}>${label}</button>`

/** The platform taking the click: it closes its banner. */
const closeOnClick = (): void => document.getElementById('onetrust-reject-all-handler')?.addEventListener('click', () => document.getElementById('onetrust-banner-sdk')?.remove())

beforeEach(() => {
  // A new body each time, and no listener of the case before (`harness` listens on the document: the clicks of one case are its own array).
  document.body.innerHTML = ''
})

describe('the trial pages', () => {
  it('clicks the refusal button, never the one that accepts', () => {
    trialPage('refuse')
    closeOnClick()
    const h = harness()
    h.run()
    expect(h.clicks).toEqual(['onetrust-reject-all-handler'])
    expect(h.reports).toEqual(['refused'])
  })

  it('clicks nothing when there is no refusal button, and says the banner is only hidden', () => {
    trialPage('no-refuse')
    const h = harness()
    h.run()
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['hidden'])
  })
})

describe('the trial pages, opened one after the other', () => {
  it.each(['refuse', 'no-refuse'])('%s asks again whatever the other page recorded', (name) => {
    const html = readFileSync(join(__dirname, '..', '..', 'compat', 'cookie-banner-pages', `${name}.html`), 'utf8')
    trialPage(name)
    document.cookie = 'OptanonAlertBoxClosed=1; path=/'
    new Function(html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>')))()
    expect(document.getElementById('onetrust-banner-sdk')).not.toBeNull()
    // Removed by an engine; the DOM of the tests keeps the name with an empty value.
    expect(document.cookie).not.toContain('OptanonAlertBoxClosed=1')
  })
})

describe('what is never clicked', () => {
  it.each(['Tout accepter', 'Accept all', 'Accept', 'OK', "J'accepte", 'Gérer les choix', 'Accept or reject in settings', '', 'Aceptar todo'])('a refusal button that says « %s »', (label) => {
    banner(reject(label))
    const h = harness()
    h.run()
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['hidden'])
  })

  it('a button that says a refusal but is no refusal button of a known platform', () => {
    document.body.innerHTML = '<div id="our-banner"><button id="no">Tout refuser</button></div>'
    const h = harness()
    h.run()
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual([])
  })

  it('a link that leads away from the page', () => {
    banner('<a id="onetrust-reject-all-handler" href="https://elsewhere.test/refuse">Tout refuser</a>')
    const h = harness()
    h.run()
    expect(h.clicks).toEqual([])
  })

  it('a disabled button', () => {
    banner(reject('Tout refuser', 'disabled'))
    const h = harness()
    h.run()
    expect(h.clicks).toEqual([])
  })

  it.each(['style="display: none"', 'style="visibility: hidden"', 'hidden'])('a banner the page itself closed (%s): it is not even reported', (attribute) => {
    banner(reject('Tout refuser'), attribute)
    const h = harness()
    h.run()
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual([])
  })

  it('a banner of a site that already holds an answer: the answer of the user is not replaced', () => {
    banner(reject('Tout refuser'))
    const h = harness(() => 'other=1; OptanonAlertBoxClosed=2026-01-01')
    h.run()
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['answered'])
  })

  it('anything, when the banners are only hidden', () => {
    banner(reject('Tout refuser'))
    const h = harness()
    h.run('hide')
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['hidden'])
  })
})

describe('what is said of a click', () => {
  it('hidden, not refused, when the platform keeps its banner and records nothing', () => {
    banner(reject('Reject all'))
    const h = harness()
    h.run()
    expect(h.clicks).toEqual(['onetrust-reject-all-handler'])
    expect(h.reports).toEqual(['hidden'])
  })

  it('refused when the platform records the answer, even with its banner still there', () => {
    banner(reject('Reject all'))
    let cookies = ''
    document.getElementById('onetrust-reject-all-handler')!.addEventListener('click', () => (cookies = 'OptanonAlertBoxClosed=1'))
    const h = harness(() => cookies)
    h.run()
    expect(h.reports).toEqual(['refused'])
  })

  it('waits for buttons the platform draws after its frame', () => {
    banner('')
    let looks = 0
    const h = harness(() => {
      if (++looks === 2) {
        document.getElementById('onetrust-banner-sdk')!.innerHTML = reject('Tout refuser')
        closeOnClick()
      }
      return ''
    })
    h.run()
    expect(h.reports).toEqual(['refused'])
  })

  it('reaches into the open shadow root of a platform that draws there', () => {
    const host = document.createElement('div')
    host.id = 'usercentrics-root'
    document.body.append(host)
    const root = host.attachShadow({ mode: 'open' })
    root.innerHTML = '<div data-testid="uc-default-banner"><button data-testid="uc-deny-all-button">Deny</button></div>'
    let clicked = false
    root.querySelector('button')!.addEventListener('click', () => {
      clicked = true
      root.innerHTML = ''
    })
    const h = harness()
    h.run()
    expect(clicked).toBe(true)
    expect(h.reports).toEqual(['refused'])
  })

  it('reads a cookie whose value is not URL-encoded as it is', () => {
    document.body.innerHTML = '<div class="cky-consent-container"><button class="cky-btn-reject">Reject All</button></div>'
    const h = harness(() => 'cookieyes-consent=%E0%A4%A,action:yes')
    h.run()
    expect(h.reports).toEqual(['answered'])
  })
})

// Seen on real sites: Didomi writes its token before any answer, and taking it for one left every first visit unanswered.
describe('the token of Didomi', () => {
  const visitor = { user_id: 'u', created: '2026-12-16', updated: '2026-12-16', version: null }
  const token = (more: object = {}): string => btoa(JSON.stringify({ ...visitor, ...more }))
  const visit = (cookies: () => string, stored: Record<string, string> = {}): Harness => {
    document.body.innerHTML = '<div id="didomi-popup"><span class="didomi-continue-without-agreeing" id="no">Continuer sans accepter →</span></div>'
    const h = harness(cookies, stored)
    h.run()
    return h
  }

  it('of a first visit is no answer: the banner is refused', () => {
    expect(visit(() => `didomi_token=${token()}`, { didomi_token: token() }).clicks).toEqual(['no'])
  })

  it.each([
    ['purposes in the cookie', `didomi_token=${token({ purposes: { disabled: ['a'] } })}`, {}],
    ['vendors in the cookie', `didomi_token=${token({ vendors_li: { enabled: ['a'] } })}`, {}],
    ['purposes in the storage', '', { didomi_token: token({ purposes: { enabled: ['a'] } }) }],
    ['a consent string', 'euconsent-v2=CQabc', {}]
  ])('with %s is the answer of the user', (_what, cookies, stored) => {
    const h = visit(() => cookies, stored as Record<string, string>)
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['answered'])
  })

  it('that cannot be read counts as an answer, and says why', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})
    try {
      expect(visit(() => 'didomi_token=***').reports).toEqual(['answered'])
      expect(debug).toHaveBeenCalledWith(expect.stringContaining('cannot be read'), 'didomi_token', expect.any(String))
    } finally {
      debug.mockRestore()
    }
  })
})

describe('the words of a button', () => {
  it.each(['Reject all', 'Refuse', 'Decline', 'Deny all', 'I disagree', 'Continue without accepting', 'Only necessary cookies', 'Essential cookies only', 'Tout refuser', 'Continuer sans accepter', 'Uniquement les cookies nécessaires', 'Non, merci', 'Rechazar todo', 'Continuar sin aceptar', 'Alle ablehnen', 'Rifiuta tutto', 'Alles weigeren'])('reads « %s » as a refusal', (label) => {
    expect(saysRefusal(label)).toBe(true)
  })

  it.each(['Accept all', 'Accept', 'Tout accepter', 'Paramétrer', 'Manage preferences', 'Close', '×', 'En savoir plus', 'Reject? Accept all', `Refuse ${'x'.repeat(100)}`])('does not read « %s » as one', (label) => {
    expect(saysRefusal(label)).toBe(false)
  })
})

describe('the rules', () => {
  it('forgets the recorded answers when the user asks to see the banner again', () => {
    const h = harness()
    forgetAnswers(h.page)
    expect(h.forgotten).toContain('cookie:OptanonAlertBoxClosed')
    expect(h.forgotten).toContain('storage:uc_user_interaction')
  })

  it('name each platform once, and let through hosts only', () => {
    expect(new Set(CMP_RULES.map((rule) => rule.id)).size).toBe(CMP_RULES.length)
    for (const host of REFUSABLE_CMP_HOSTS) expect(host).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/)
    expect(REFUSABLE_CMP_HOSTS.filter((host) => hostIn(host, COOKIE_BANNER_HOSTS)).length).toBeGreaterThan(8)
  })

  it('knows its own words for a state and a task', () => {
    expect([isBannerState('refused'), isBannerState('accepted'), isBannerState(1)]).toEqual([true, false, false])
    expect([isBannerTask('forget'), isBannerTask('accept'), isBannerTask(null)]).toEqual([true, false, false])
  })
})

// The traps of the security review of card 1831: each one was clicked, and must not be.
describe('the traps of the review', () => {
  const click = (html: string): Harness => {
    document.body.innerHTML = html
    const h = harness()
    h.run()
    return h
  }
  const inBanner = (buttons: string): string => `<div id="onetrust-banner-sdk">${buttons}</div>`

  it.each([
    'Refuser et s’abonner',
    'Refuser et payer',
    'Reject and pay',
    'Ablehnen und abonnieren',
    'J’accepte (je pourrai refuser plus tard)',
    'OK, accept and do not reject',
    'Refuser pour 2 €',
    'Decline offer and subscribe'
  ])('leaves « %s » alone', (label) => {
    const h = click(inBanner(reject(label)))
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['hidden'])
  })

  it('leaves a button whose screen reader name says something else', () => {
    expect(click(inBanner(reject('Refuser', 'aria-label="Refuser et s’abonner"'))).clicks).toEqual([])
    expect(click(inBanner(reject('Accept all', 'aria-label="Refuse"'))).clicks).toEqual([])
  })

  it('reads the arrow or the full stop around a refusal as decoration', () => {
    expect(click(inBanner(reject('Continuer sans accepter →'))).clicks).toEqual(['onetrust-reject-all-handler'])
  })

  it('leaves a refusal button that stands outside the banner', () => {
    const h = click(`${inBanner('')}${reject('Decline')}`)
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['hidden'])
  })

  it('has no rule for Termly: it keeps no trace of the answer, so a refusal could replace one given by hand', () => {
    const h = click('<div id="termly-code-snippet-support"><button data-tid="banner-decline">Decline</button></div><button data-tid="banner-decline">Decline</button>')
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual([])
    for (const rule of CMP_RULES) expect(rule.records.length, rule.id).toBeGreaterThan(0)
    expect(REFUSABLE_CMP_HOSTS).not.toContain('termly.io')
  })

  it.each([
    ['inside a link', `<a href="/pay">${reject('Tout refuser')}</a>`],
    ['inside a link to the same page', `<a href="#">${reject('Tout refuser')}</a>`],
    ['that is a script link', '<a id="onetrust-reject-all-handler" href="javascript:location.assign(\'/pay\')">Tout refuser</a>'],
    ['that submits a form', `<form action="/sent">${reject('Tout refuser')}</form>`],
    ['that is a submit input', '<form action="/sent"><input type="submit" id="onetrust-reject-all-handler" value="Tout refuser"></form>'],
    ['tied to a form elsewhere', reject('Tout refuser', 'form="order"')],
    ['inside a label', `<label><input type="checkbox">${reject('Tout refuser')}</label>`]
  ])('leaves a button %s', (_what, html) => {
    const h = click(inBanner(html))
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['hidden'])
  })

  it.each([
    ['a plain button of a form', `<form>${reject('Tout refuser', 'type="button"')}</form>`, ''],
    ['an anchor that stays on the page', '<a id="onetrust-reject-all-handler" href="#">Tout refuser</a>', ''],
    ['a void script anchor', '<a id="onetrust-reject-all-handler" href="javascript:void(0)">Tout refuser</a>', ''],
    ['a banner a rule hides and the platform shows inline', reject('Tout refuser'), '#onetrust-banner-sdk { display: none }'],
    ['a banner hidden on paper only', reject('Tout refuser'), '@media print { #onetrust-banner-sdk { display: none } }']
  ])('still clicks %s', (_what, html, css) => {
    document.head.innerHTML = `<style>${css}</style>`
    // No inline `display` for the paper case: only the condition of its rule keeps it out.
    const shown = css.startsWith('@media print') ? '' : 'style="display: block"'
    document.body.innerHTML = `<div id="onetrust-banner-sdk" ${shown}>${html}</div>`
    const h = harness()
    h.run()
    expect(h.clicks).toEqual(['onetrust-reject-all-handler'])
    document.head.innerHTML = ''
  })

  it.each([
    ['the banner', '#onetrust-banner-sdk { display: none }'],
    ['its wrapper', '.wrap { display: none }'],
    ['the button', '#onetrust-reject-all-handler { display: none !important }'],
    ['for this screen', '@media screen { #onetrust-banner-sdk { display: none } }'],
    ['by visibility', '.wrap { visibility: hidden }'],
    ['by opacity', '.wrap { opacity: 0 }']
  ])('leaves a banner the site’s own style sheet hides (%s)', (_what, css) => {
    document.head.innerHTML = `<style>${css}</style>`
    const h = click(`<div class="wrap">${inBanner(reject('Tout refuser'))}</div>`)
    expect(h.clicks).toEqual([])
    expect(h.reports).toEqual(['hidden'])
    document.head.innerHTML = ''
  })

  it('leaves a button a style sheet of the shadow tree hides', () => {
    const host = document.createElement('div')
    host.id = 'usercentrics-root'
    document.body.append(host)
    const root = host.attachShadow({ mode: 'open' })
    root.innerHTML = '<style>[data-testid="uc-default-banner"] { display: none }</style><div data-testid="uc-default-banner"><button data-testid="uc-deny-all-button">Deny</button></div>'
    // This DOM lists no sheets of a shadow tree; an engine does (`ShadowRoot.styleSheets`).
    Object.defineProperty(root, 'styleSheets', { get: () => [root.querySelector('style')!.sheet] })
    let clicked = false
    root.querySelector('button')!.addEventListener('click', () => (clicked = true))
    const h = harness()
    h.run()
    expect(clicked).toBe(false)
    expect(h.reports).toEqual(['hidden'])
  })

  // The shapes an engine gives nested CSS (`.wrap { #banner {} }`), which the DOM of the tests does not parse.
  const hidden = { getPropertyValue: (name: string) => (name === 'display' ? 'none' : ''), getPropertyPriority: () => '' }
  const shows = { getPropertyValue: () => '', getPropertyPriority: () => '' }
  it.each([
    ['a nested rule', { selectorText: '.wrap', style: shows, cssRules: [{ selectorText: '& #onetrust-banner-sdk', style: hidden, cssRules: [] }] }],
    ['a nested rule written without `&`', { selectorText: '.wrap', style: shows, cssRules: [{ selectorText: '#onetrust-banner-sdk', style: hidden }] }],
    ['declarations under a nested at-rule', { selectorText: '.wrap', style: shows, cssRules: [{ cssRules: [{ style: hidden }] }] }]
  ])('leaves a banner hidden by %s', (_what, rule) => {
    Object.defineProperty(document, 'styleSheets', { configurable: true, get: () => [{ cssRules: [rule] }] })
    try {
      const h = click(`<div class="wrap">${inBanner(reject('Tout refuser'))}</div>`)
      expect(h.clicks).toEqual([])
      expect(h.reports).toEqual(['hidden'])
    } finally {
      delete (document as unknown as { styleSheets?: unknown }).styleSheets
    }
  })

  it('does not hide the banner for a nested rule of another element', () => {
    const rule = { selectorText: '.elsewhere', style: hidden, cssRules: [{ selectorText: '& #onetrust-banner-sdk', style: hidden }] }
    Object.defineProperty(document, 'styleSheets', { configurable: true, get: () => [{ cssRules: [rule] }] })
    try {
      expect(click(inBanner(reject('Tout refuser'))).clicks).toEqual(['onetrust-reject-all-handler'])
    } finally {
      delete (document as unknown as { styleSheets?: unknown }).styleSheets
    }
  })

  it('says which selector of the page cannot be matched, and reads the next rule', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})
    Object.defineProperty(document, 'styleSheets', { configurable: true, get: () => [{ cssRules: [{ selectorText: '#[', style: hidden }, { selectorText: '#onetrust-banner-sdk', style: hidden }] }] })
    try {
      expect(click(inBanner(reject('Tout refuser'))).clicks).toEqual([])
      expect(debug).toHaveBeenCalledWith(expect.stringContaining('cannot be matched'), '#[', expect.any(String))
    } finally {
      delete (document as unknown as { styleSheets?: unknown }).styleSheets
      debug.mockRestore()
    }
  })

  it.each([
    ['with an empty address, which reloads', '<a id="onetrust-reject-all-handler" href="">Tout refuser</a>'],
    ['whose « # » a base address sends elsewhere', '<base href="https://elsewhere.test/"><a id="onetrust-reject-all-handler" href="#">Tout refuser</a>'],
    ['inside a link of a drawing', `<svg><a xlink:href="/pay"><foreignObject>${reject('Tout refuser')}</foreignObject></a></svg>`]
  ])('leaves a button %s', (_what, html) => {
    expect(click(inBanner(html)).clicks).toEqual([])
  })

  it('reads the other sheets of a page when one cannot be read', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})
    const unreadable = {
      get cssRules(): never {
        throw new Error('cross origin')
      }
    }
    Object.defineProperty(document, 'styleSheets', { configurable: true, get: () => [unreadable] })
    try {
      expect(click(inBanner(reject('Tout refuser'))).clicks).toEqual(['onetrust-reject-all-handler'])
      expect(debug).toHaveBeenCalledWith(expect.stringContaining('cannot be read'), 'cross origin')
    } finally {
      delete (document as unknown as { styleSheets?: unknown }).styleSheets
      debug.mockRestore()
    }
  })
})

describe('the hiding that comes before the lists', () => {
  it('covers the banner of every platform Lucium knows, so that « Masqué » is true', () => {
    const css = consentWallCss()
    for (const rule of CMP_RULES) for (const selector of rule.shadowHost ? [rule.shadowHost] : rule.banner) expect(css, rule.id).toContain(selector)
  })
})
