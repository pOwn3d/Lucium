// What the stand-in rule of the cookie banners does to the scrolling, measured in a headless Chromium (no window): the text of a rule does not say it.
// Each page is measured without Lucium, with the first rule (`auto` on both) and with the present one, in standards and in quirks mode.
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cookieBannerCss } from './blocker'

async function launch(): Promise<Browser | null> {
  try {
    // Playwright's own headless Chromium when it is installed, else the Chrome of the machine (the CI runners have one).
    return await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }))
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

/** The first stand-in rule, kept here as the reference of what it let scroll. */
const OLD_RULE = 'html, body { overflow: auto !important; }'

interface Result { wheel: boolean; key: boolean; script: boolean; sticky: boolean }

// The application injects the sheet as a "user" sheet, whose !important beats the page's. A first cascade layer does the same against these pages.
function html(quirks: boolean, sheet: string, own: string, body: string): string {
  return `${quirks ? '' : '<!doctype html>'}<html><head><style>@layer lucium { ${sheet} }</style><style>${own}</style></head><body>${body}</body></html>`
}

// Waits for a scroll to start and then to hold still for a few frames.
const SETTLE = `new Promise((done) => setTimeout(() => {
  let last = NaN, same = 0
  const look = () => {
    const now = document.getElementById('end').getBoundingClientRect().top
    same = now === last ? same + 1 : 0
    last = now
    if (same < 5) requestAnimationFrame(look); else done()
  }
  look()
}, 150))`
const END_TOP = "document.getElementById('end').getBoundingClientRect().top"

async function measure(context: BrowserContext, document: string): Promise<Result> {
  async function moved(act: (page: Page) => Promise<unknown>): Promise<{ from: number; to: number; barTop: number }> {
    const page = await context.newPage()
    try {
      await page.setContent(document)
      await page.evaluate(SETTLE)
      const from = await page.evaluate<number>(END_TOP)
      await act(page)
      await page.evaluate(SETTLE)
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

const BLOCKED: string[] = ['fixed body scrolls, html hidden', 'fixed body scrolls', 'lock, fixed body with inset', 'lock, fixed body with height', 'lock, html and body fixed', 'lock, content-visibility', 'lock, transformed fixed body']
const BOUNDED_BODY = ['height 100%', 'body is the scroll box', 'absolute body scrolls', 'lock with height 100%', 'lock, contain paint', 'lock, contain strict', 'lock, container size', 'lock, contain on html']

describe.skipIf(!browser)('cookieBannerCss, the scrolling it leaves (headless Chromium)', () => {
  const measured = new Map<string, { none: Result; old: Result; now: Result }>()

  beforeAll(async () => {
    const queue = [false, true].flatMap((quirks) => PAGES.map(([name, own, body]) => ({ key: `${quirks ? 'quirks' : 'standards'}: ${name}`, quirks, own, body: body ?? BAR + LONG })))
    await Promise.all(Array.from({ length: 4 }, async () => {
      // One context per worker: the keyboard and the wheel go to the page in front of its context.
      const context = await browser!.newContext({ viewport: { width: 800, height: 600 } })
      for (let item = queue.shift(); item; item = queue.shift()) {
        const { key, quirks, own, body } = item
        const under = (sheet: string) => measure(context, html(quirks, sheet, own, body))
        measured.set(key, { none: await under(''), old: await under(OLD_RULE), now: await under(cookieBannerCss()) })
      }
      await context.close()
    }))
  }, 240_000)

  afterAll(async () => { await browser?.close() })

  it('measured every page in both modes', () => {
    expect(measured.size).toBe(PAGES.length * 2)
  })

  const everyMode = (names: string[]) => ['standards', 'quirks'].flatMap((mode) => names.map((name) => `${mode}: ${name}`)).sort()
  const pagesWhere = (lost: (result: { none: Result; old: Result; now: Result }) => boolean) => [...measured].filter(([, result]) => lost(result)).map(([page]) => page).sort()

  // The compromise, written down: no style sheet frees these and keeps the other pages whole. A change of either list is a change of behaviour.
  it('stops the wheel, against no Lucium or the first rule, only where <body> is fixed or a transformed box', () => {
    expect(pagesWhere(({ none, old, now }) => (none.wheel || old.wheel) && !now.wheel)).toEqual(everyMode(BLOCKED))
  })

  it('stops PageDown and the scrolling from a script on no other page', () => {
    const lost = pagesWhere(({ none, old, now }) => ((none.key || old.key) && !now.key) || ((none.script || old.script) && !now.script))
    expect(lost.filter((page) => !everyMode(BLOCKED).includes(page))).toEqual([])
  })

  it('lets a sticky bar go, on a page that still scrolls, only where <body> has a bounded height', () => {
    expect(pagesWhere(({ none, old, now }) => now.wheel && !now.sticky && (none.sticky || old.sticky)).filter((page) => !everyMode(BOUNDED_BODY).includes(page))).toEqual([])
  })

  it('keeps the wheel, PageDown, the script and the sticky bar on a plain page and on a locked one', () => {
    for (const page of everyMode(['plain', 'overflow-x hidden on body', 'lock on body', 'lock on html', 'lock on both', 'important lock'])) {
      expect(measured.get(page)?.now, page).toEqual({ wheel: true, key: true, script: true, sticky: true })
    }
  })

  // `position: static` on <body> would free the fixed ones above, and leaves this application with a box of no height in quirks mode.
  it('leaves an application laid out inside a fixed <body> as it was', () => {
    for (const page of everyMode(['scroller inside a fixed body', 'flex application in a fixed body'])) expect(measured.get(page)?.now, page).toEqual(measured.get(page)?.none)
  })
})
