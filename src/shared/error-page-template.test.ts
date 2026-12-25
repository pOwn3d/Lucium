// The frame of the error pages: its colours are the design tokens, its tones are the families of failure, and what the engine finds by class stays.

import { describe, expect, it } from 'vitest'
import tokensCss from '../renderer/tokens.css?raw'
import { ERROR_PAGE_STYLE, ERROR_TONES, errorButton, errorFrame, errorMore, escapeText } from './error-page-template'
import { errorActionUrl, renderErrorPage } from './error-pages'
import { tokenValues, type TokenContext } from './design-tokens'


describe('errorFrame', () => {
  const frame = { tone: 'danger', label: 'Famille <i>', icon: '<svg></svg>', title: 'Titre <b>', content: '<p>Texte</p>', actions: '<a class="button" href="x">Ok</a>' } as const

  it('draws the pill (icon and words, the status before them), then the title, the address, the content, the actions, and what is folded under a line', () => {
    expect(errorFrame(frame)).toBe('<div class="ep-pill danger"><svg></svg><span>Famille &lt;i&gt;</span></div><h1>Titre &lt;b&gt;</h1><p>Texte</p><div class="actions"><a class="button" href="x">Ok</a></div>')
    const full = errorFrame({ ...frame, code: 404, address: 'https://a.test/?<', favicon: '<i></i>', after: '<details></details>' })
    expect(full).toContain('<span><b>404</b> · Famille &lt;i&gt;</span>')
    expect(full).toContain('<p class="ep-addr"><i></i><span>https://a.test/?&lt;</span></p>')
    expect(full).toMatch(/<\/div><div class="folds"><details><\/details><\/div>$/)
  })

  it('has a tint for each tone of the family, in the stylesheet', () => {
    for (const tone of ERROR_TONES) expect(ERROR_PAGE_STYLE, tone).toContain(`.ep-pill.${tone}{`)
  })

  it('gives the focus to a button only when asked to', () => {
    expect(errorButton('h', 'Réessayer', 'button', true)).toBe('<a class="button" href="h" autofocus>Réessayer</a>')
    expect(errorButton('h', 'Réessayer')).not.toContain('autofocus')
  })

  it('escapes the title and the label of a button, and the address of a link', () => {
    expect(errorButton('lucium-error:retry?n="x"', 'A & <b>')).toBe('<a class="button" href="lucium-error:retry?n=&quot;x&quot;">A &amp; &lt;b&gt;</a>')
    expect(escapeText(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&#39;')
  })

  it('keeps the classes the engine checks find the buttons by: a.button, and a.proceed for the discreet one', () => {
    expect(errorButton('h', 'Réessayer')).toContain('class="button"')
    expect(errorButton('h', 'Continuer', 'proceed')).toContain('class="proceed"')
  })
})

describe('the stylesheet of an error page', () => {
  it('holds the design tokens of tokens.css, so that the page has the same colours as the application: read back from the page, every token has the value it has in the application', () => {
    const contexts: TokenContext[] = [
      { scheme: 'light', hue: 250 },
      { scheme: 'dark', hue: 250 },
      { scheme: 'light', hue: 140 },
      { scheme: 'dark', hue: 60 },
      { scheme: 'light', hue: 250, contrast: true },
      { scheme: 'dark', hue: 250, contrast: 'forced' },
      { scheme: 'light', hue: 250, transparency: true },
      { scheme: 'dark', hue: 250, transparency: 'forced' }
    ]
    for (const context of contexts) {
      const application = tokenValues(tokensCss, context)
      const page = tokenValues(ERROR_PAGE_STYLE, context)
      expect(application.size).toBeGreaterThan(50)
      // Every token of the application but the new interface's (their block of tokens.css stays out of the page, so that it does not grow).
      const newInterface = new Set(tokensCss.slice(tokensCss.indexOf('The tokens of the new interface'), tokensCss.indexOf('The parts that do not follow the system')).match(/--[a-z0-9-]+(?=\s*:)/g)!)
      // The few of them the frame reads are set on `html` (see below), which the reader of tokens leaves aside.
      const carried = [...application.keys()].filter((name) => !newInterface.has(name))
      expect([...page.keys()].sort()).toEqual(carried.sort())
      for (const name of carried) expect(page.get(name), `${name} ${JSON.stringify(context)}`).toBe(application.get(name))
    }
    // The page follows the appearance of the system: without this, light-dark() would always give the light side.
    expect(ERROR_PAGE_STYLE).toMatch(/color-scheme:\s*light dark/)
  })

  it('takes every colour and size from a token: no colour is written in the frame', () => {
    const frameStyle = ERROR_PAGE_STYLE.slice(ERROR_PAGE_STYLE.indexOf('html,body{'))
    expect(frameStyle).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
    for (const name of frameStyle.match(/var\((--[a-z0-9-]+)\)/g)?.map((v) => v.slice(4, -1)) ?? []) expect(ERROR_PAGE_STYLE, name).toContain(`${name}:`)
  })

  it('is small enough to travel in every page: the comments and the indentation are gone', () => {
    expect(ERROR_PAGE_STYLE).not.toContain('/*')
    expect(ERROR_PAGE_STYLE.length).toBeLessThan(10_000)
    // Of the tokens of the new interface, only those the frame reads are carried.
    expect(ERROR_PAGE_STYLE).not.toContain('--espace')
    expect(ERROR_PAGE_STYLE).not.toContain('--inverse')
  })

  it('takes its ground, texts and accent from the new interface, with the values of its sheets, and draws the ring of the keyboard in the accent', () => {
    const own = ERROR_PAGE_STYLE.slice(ERROR_PAGE_STYLE.indexOf('html{--fenetre:'), ERROR_PAGE_STYLE.indexOf('html,body{'))
    expect(own).toContain('--fenetre:light-dark(#F5F4F8, #1E1E25);')
    expect(own).toContain('--accent:var(--theme-accent, light-dark(#3D2BD0, #A193F8));')
    expect(ERROR_PAGE_STYLE).toContain('background:var(--fenetre);color:var(--texte)')
    expect(ERROR_PAGE_STYLE).toContain('a:focus-visible,summary:focus-visible{outline:var(--focus-width) solid var(--accent)')
  })
})

describe('the frame of design handoff § 10', () => {
  it('is a column of 520 px with a pill, a 22 px title and folded parts of 30 px under a line (mockup T04)', () => {
    expect(ERROR_PAGE_STYLE).toContain('max-width:calc(520px + 2 * var(--sp-5))')
    expect(ERROR_PAGE_STYLE).toContain('.ep-pill svg{width:12px;height:12px}')
    expect(ERROR_PAGE_STYLE).toMatch(/h1\{[^}]*font-size:var\(--t-2xl\)[^}]*font-weight:var\(--w-semibold\)/)
    expect(ERROR_PAGE_STYLE).toContain('.folds summary{min-height:30px')
    expect(ERROR_PAGE_STYLE).toContain('border-top:1px solid var(--ligne)')
  })

  it('folds « Plus d’options » behind a drawn chevron, and has nothing to fold when there is nothing', () => {
    const more = errorMore('Plus', '<a>x</a>')
    expect(more).toMatch(/^<details class="more"><summary><svg [^>]*aria-hidden="true"[^>]*>.*<\/svg><span>Plus<\/span><\/summary><div><a>x<\/a><\/div><\/details>$/)
    expect(more).not.toContain('▸')
    expect(errorMore('Plus', '')).toBe('')
    expect(errorButton('h', 'Ouvrir', 'link')).toBe('<a class="link" href="h">Ouvrir</a>')
  })
})

describe('the pages built on the frame', () => {
  const load = renderErrorPage({ kind: 'load', url: 'https://exemple.fr/', name: 'ERR_CONNECTION_REFUSED', nonce: 'n1' })
  it('are drawn in it, with the retry button where the engine looks for it', () => {
    expect(load.body).toContain('<div class="ep-pill neutral">')
    expect(load.body).toContain(`<a class="button" href="${errorActionUrl('retry', 'n1')}" autofocus>`)
    expect(load.head).toContain('.ep-pill.danger')
  })
  it('give the unsafe connection the colour of a danger', () => {
    const page = renderErrorPage({ kind: 'certificate', url: 'https://x.test/', name: 'ERR_CERT_DATE_INVALID', nonce: 'n2', canGoBack: false, certificate: null })
    expect(page.body).toContain('<div class="ep-tile danger">')
  })
})
