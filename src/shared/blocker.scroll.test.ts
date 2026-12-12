// What the stand-in rule of the cookie banners does to the scrolling, measured in a headless Chromium (no window): the text of a rule does not say it.
// Each page is measured without the rule and with it, with and without a known consent container in it, in standards and in quirks mode.
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cookieBannerCss } from './blocker'

// Without this a keyboard scroll is animated: the page has not moved yet when the key returns, and what the measure reads depends on how soon the
// loaded machine draws the animation. With it the position is final at once, and what scrolls is the same.
const LAUNCH = { args: ['--disable-smooth-scrolling'] }

async function launch(): Promise<Browser | null> {
  try {
    // Playwright's own headless Chromium when it is installed, else the Chrome of the machine (the CI runners have one).
    return await chromium.launch(LAUNCH).catch(() => chromium.launch({ ...LAUNCH, channel: 'chrome' }))
  } catch (error) {
    // The CI must measure: only a contributor's machine with no browser may leave these out, and is told so.
    if (process.env.CI) throw error
    console.warn(`blocker.scroll.test.ts skipped: no headless Chromium could start (${String(error)})`)
    return null
  }
}

const browser = await launch()

const FIXED = 'position:fixed;inset:0'
const BOUNDED = 'html{height:100%}body{height:100%;overflow:hidden;'
const LONG = '<div style="height:3000px">long</div><div id="end" style="height:10px">end</div>'
const BAR = '<div id="bar" style="position:sticky;top:0;height:20px">bar</div>'

/** Name, the page's own style, and its content when it is not the plain long page. */
const PAGES: [string, string, string?][] = [
  ['plain', ''],
  ['overflow-x hidden on body', 'body{overflow-x:hidden}'],
  ['height 100%', 'html,body{height:100%;margin:0}'],
  ['body is the scroll box', 'html{height:100%;overflow:hidden}body{height:100%;margin:0;overflow:auto}'],
  ['fixed body scrolls, html hidden', `html{overflow:hidden}body{${FIXED};overflow:auto;margin:0}`],
  ['fixed body scrolls', `body{${FIXED};overflow:auto;margin:0}`],
  ['absolute body scrolls', 'html{overflow:hidden}body{position:absolute;inset:0;overflow:auto;margin:0}'],
  ['scroller inside a fixed body', `body{${FIXED};margin:0}main{position:absolute;inset:0;overflow:auto}`, `<main>${BAR}${LONG}</main>`],
  ['flex application in a fixed body', `body{${FIXED};margin:0;display:flex;flex-direction:column}main{flex:1;overflow:auto}`, `<main>${BAR}${LONG}</main>`],
  ['lock on body', 'body{overflow:hidden}'],
  ['lock on html', 'html{overflow:hidden}'],
  ['lock on both', 'html,body{overflow:hidden}'],
  ['important lock', 'html,body{overflow:hidden!important}'],
  ['lock with height 100%', 'html,body{height:100%;margin:0;overflow:hidden}'],
  ['lock, fixed body with inset', `body{${FIXED};overflow:hidden;margin:0}`],
  ['lock, fixed body with height', 'body{position:fixed;width:100%;height:100%;overflow:hidden;margin:0}'],
  ['lock, html and body fixed', 'html,body{position:fixed;width:100%;height:100%;overflow:hidden;margin:0}'],
  ['lock, body fixed at the top', 'body{position:fixed;top:0;width:100%}'],
  ['lock, contain paint', `${BOUNDED}contain:paint}`],
  ['lock, contain strict', `${BOUNDED}contain:strict}`],
  ['lock, content-visibility', `${BOUNDED}content-visibility:auto}`],
  ['lock, container size', `${BOUNDED}container-type:size}`],
  ['lock, contain on html', 'html{height:100%;overflow:hidden;contain:paint}'],
  ['lock, transformed fixed body', `body{${FIXED};transform:translateZ(0);overflow:hidden}`]
]

const BANNER = '<div id="onetrust-banner-sdk" style="position:fixed;bottom:0;left:0;width:100%;height:60px">banner</div>'

interface Result { wheel: boolean; key: boolean; script: boolean; sticky: boolean }
interface Measures { none: Result; bare: Result; locked: Result; freed: Result }

// The application injects the sheet as a "user" sheet, whose !important beats the page's. A first cascade layer does the same against these pages.
function html(quirks: boolean, sheet: string, own: string, body: string): string {
  return `${quirks ? '' : '<!doctype html>'}<html><head><style>@layer lucium { ${sheet} }</style><style>${own}</style></head><body>${body}</body></html>`
}

// Waits for the end marker to hold still for a few frames: after the load, and after an action.
const SETTLED = `new Promise((done) => {
  let last = NaN, same = 0
  const look = () => {
    const now = document.getElementById('end').getBoundingClientRect().top
    same = now === last ? same + 1 : 0
    last = now
    if (same < 5) requestAnimationFrame(look); else done()
  }
  look()
})`
const END_TOP = "document.getElementById('end').getBoundingClientRect().top"

async function measure(context: BrowserContext, document: string): Promise<Result> {
  async function moved(act: (page: Page) => Promise<unknown>): Promise<{ from: number; to: number; barTop: number }> {
    const page = await context.newPage()
    try {
      await page.setContent(document)
      await page.evaluate(SETTLED)
      const from = await page.evaluate<number>(END_TOP)
      await act(page)
      await page.evaluate(SETTLED)
      return { from, to: await page.evaluate<number>(END_TOP), barTop: await page.evaluate<number>("document.getElementById('bar').getBoundingClientRect().top") }
    } finally {
      await page.close()
    }
  }
  const [wheel, key, script] = [
    await moved(async (page) => {
      await page.mouse.move(400, 300)
      for (let turn = 0; turn < 4; turn++) await page.mouse.wheel(0, 2000)
    }),
    await moved((page) => page.keyboard.press('PageDown')),
    // What the keyboard navigation does: it scrolls the scrolling element, which a quirks page can lose.
    await moved((page) => page.evaluate('document.scrollingElement && document.scrollingElement.scrollBy(0, 500)'))
  ]
  const reached = wheel.to < 600
  return { wheel: reached, key: key.to < key.from, script: script.to < script.from, sticky: reached && Math.abs(wheel.barTop) < 1 }
}

describe.skipIf(!browser)('cookieBannerCss, the scrolling it leaves (headless Chromium)', () => {
  const measured = new Map<string, Measures>()

  beforeAll(async () => {
    const queue = [false, true].flatMap((quirks) => PAGES.map(([name, own, body]) => ({ key: `${quirks ? 'quirks' : 'standards'}: ${name}`, quirks, own, body: body ?? BAR + LONG })))
    const rule = cookieBannerCss()
    await Promise.all(Array.from({ length: 4 }, async () => {
      // One context per worker: the keyboard and the wheel go to the page in front of its context.
      const context = await browser!.newContext({ viewport: { width: 800, height: 600 } })
      for (let item = queue.shift(); item; item = queue.shift()) {
        const { key, quirks, own, body } = item
        const under = (sheet: string, banner: boolean) => measure(context, html(quirks, sheet, own, banner ? body + BANNER : body))
        measured.set(key, { none: await under('', false), bare: await under(rule, false), locked: await under('', true), freed: await under(rule, true) })
      }
      await context.close()
    }))
  // The whole run of the unit tests loads the machine (a CI runner has a few cores for some fifteen hundred files): a generous limit, the work itself is cut above.
  }, 600_000)

  // Closing a browser takes over the 10 s a hook has by default on a loaded Windows runner: the processes end and their profile is removed.
  afterAll(async () => { await browser?.close() }, 60_000)

  // What the measure rests on: nothing is left to happen when the key returns, so no wait of a fixed length decides what is read.
  it('reads a keyboard scroll that is already over when the key returns', async () => {
    const context = await browser!.newContext({ viewport: { width: 800, height: 600 } })
    const page = await context.newPage()
    await page.setContent(html(false, '', '', BAR + LONG))
    await page.evaluate(SETTLED)
    const from = await page.evaluate<number>(END_TOP)
    await page.keyboard.press('PageDown')
    const atOnce = await page.evaluate<number>(END_TOP)
    await page.evaluate(SETTLED)
    expect(atOnce).toBeLessThan(from)
    expect(atOnce).toBe(await page.evaluate<number>(END_TOP))
    await context.close()
  })

  it('measured every page in both modes', () => {
    expect(measured.size).toBe(PAGES.length * 2)
  })

  const everyMode = (names: string[]) => ['standards', 'quirks'].flatMap((mode) => names.map((name) => `${mode}: ${name}`)).sort()
  const pagesWhere = (test: (result: Measures) => boolean) => [...measured].filter(([, result]) => test(result)).map(([page]) => page).sort()

  // A page that holds no known consent container is not touched at all: it scrolls exactly as it does without Lucium, whatever its <body> is.
  it('leaves every page without a known consent container as it is, with the wheel, PageDown, a script and a sticky bar', () => {
    expect(pagesWhere(({ none, bare }) => JSON.stringify(none) !== JSON.stringify(bare))).toEqual([])
    // The pages the first rules broke: a fixed <body> that scrolls by itself, and an application laid out inside a fixed <body>.
    for (const page of everyMode(['fixed body scrolls, html hidden', 'fixed body scrolls', 'scroller inside a fixed body', 'flex application in a fixed body'])) {
      expect(measured.get(page)?.bare, page).toEqual(measured.get(page)?.none)
    }
  })

  // The locks a banner sets (and that a page with a consent container is the one to carry). `content-visibility` is the one no sheet frees here.
  const LOCKS = ['lock on body', 'lock on html', 'lock on both', 'important lock', 'lock with height 100%', 'lock, fixed body with inset', 'lock, fixed body with height',
    'lock, html and body fixed', 'lock, body fixed at the top', 'lock, contain paint', 'lock, contain strict', 'lock, container size', 'lock, contain on html', 'lock, transformed fixed body']

  it('frees the wheel, PageDown and a script on a page that holds a known consent container and is locked', () => {
    for (const page of everyMode(LOCKS)) {
      const { locked, freed } = measured.get(page)!
      expect(locked.wheel, `${page} is locked without the rule`).toBe(false)
      expect({ wheel: freed.wheel, key: freed.key, script: freed.script }, page).toEqual({ wheel: true, key: true, script: true })
    }
  })

  it('keeps the sticky bars, on the locked pages whose <body> has no bounded height', () => {
    for (const page of everyMode(['lock on body', 'lock on html', 'lock on both', 'important lock', 'lock, fixed body with inset',
      'lock, body fixed at the top', 'lock, contain on html', 'lock, transformed fixed body'])) {
      expect(measured.get(page)?.freed, page).toEqual({ wheel: true, key: true, script: true, sticky: true })
    }
    // A plain page that also carries a banner container loses nothing.
    for (const page of everyMode(['plain', 'overflow-x hidden on body'])) expect(measured.get(page)?.freed, page).toEqual(measured.get(page)?.none)
  })

  // Written down: a change of either list is a change of behaviour.
  it('lets a sticky bar go, on a page that holds a consent container and still scrolls, only where <body> is bounded (a height or a fixed box)', () => {
    expect(pagesWhere(({ freed }) => freed.wheel && !freed.sticky)).toEqual([...everyMode(['body is the scroll box', 'height 100%', 'lock with height 100%', 'lock, html and body fixed',
      'lock, contain paint', 'lock, contain strict', 'lock, container size']), 'quirks: lock, fixed body with height', 'standards: flex application in a fixed body'].sort())
  })

  it('does not free a page held by content-visibility, and empties a flex application in a fixed <body> in quirks mode, when a container is present', () => {
    expect(pagesWhere(({ freed }) => !freed.wheel)).toEqual([...everyMode(['lock, content-visibility']), 'quirks: flex application in a fixed body'].sort())
  })
})
