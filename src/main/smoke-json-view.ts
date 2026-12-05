// Engine checks for the JSON viewer, run inside a real Electron over HTTP: the unit tests run the viewer over a document built by hand, so only this
// suite sees the document Chromium really makes for a JSON answer (its own « Pretty-print » box next to the text, in a user agent shadow root) and the
// whole way there (type of the answer, mark of the tab, probe, viewer). A local server answers with JSON, with and without a strict policy, with JSON
// that is not valid, with a
// `+json` type, with a plain text named `.json`, and with HTML pages that hold one `<pre>` of JSON, which the viewer must leave alone.
// Run alone with `LUCIUM_SMOKE_ONLY=json-view`.

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { webContents as allWebContents, type WebContents } from 'electron'
import type { SmokeContext } from './smoke'
import { noteCheck, recorderOf, waiterOf } from './smoke-kit'

type Check = (name: string, ok: boolean, detail?: string) => void

const waitFor = waiterOf(10_000, 60)

// A number of 20 digits: a viewer (or a box) that goes through a number of JavaScript would round it.
const SOURCE = '{"docs":[{"id":1,"name":"logo.png"},{"id":2,"name":"photo.jpg"}],"total":12345678901234567890}'
const HTML_ONE_PRE = `<!doctype html><meta charset="utf-8"><title>Page</title><body><pre>${SOURCE}</pre></body>`
// An HTML page that copies the shape of Chromium's document.
const HTML_COPY = `<!doctype html><meta charset="utf-8"><title>Copie</title><body><pre>${SOURCE}</pre><div class="json-formatter-container"></div></body>`

const ANSWERS: Record<string, { type: string; body: string; policy?: string }> = {
  '/api': { type: 'application/json', body: SOURCE },
  '/strict': { type: 'application/json; charset=utf-8', body: SOURCE, policy: "default-src 'self'" },
  '/problem': { type: 'application/problem+json', body: SOURCE },
  '/bad': { type: 'application/json', body: '{"a": 1,}' },
  '/data.json': { type: 'text/plain; charset=utf-8', body: SOURCE },
  '/page': { type: 'text/html; charset=utf-8', body: HTML_ONE_PRE },
  '/copy': { type: 'text/html; charset=utf-8', body: HTML_COPY }
}

/** What the document is made of, and what of it can be seen. */
const DESCRIBE = `(() => {
  const shown = (node) => (node ? getComputedStyle(node).display !== 'none' : null)
  const pre = document.querySelector('body > pre')
  const box = document.querySelector('body > .json-formatter-container')
  const bar = document.querySelector('.jv-bar')
  return {
    contentType: document.contentType,
    head: [...document.head.children].map((node) => node.localName),
    body: [...document.body.children].map((node) => node.localName + (node.className ? '.' + node.className : '')),
    preShown: shown(pre),
    boxShown: shown(box),
    boxChildren: box ? box.childElementCount : null,
    text: pre ? pre.textContent : null,
    viewer: !!document.querySelector('.jv'),
    styled: bar ? getComputedStyle(bar).position === 'sticky' : false,
    tree: [...document.querySelectorAll('.r')].map((row) => row.textContent).join('\\n')
  }
})()`

interface Described {
  contentType: string
  head: string[]
  body: string[]
  preShown: boolean | null
  boxShown: boolean | null
  boxChildren: number | null
  text: string | null
  viewer: boolean
  styled: boolean
  tree: string
}

interface DomNode {
  nodeId: number
  localName: string
  attributes?: string[]
  children?: DomNode[]
  shadowRoots?: DomNode[]
  shadowRootType?: string
}

/** The native checkbox of the page, found through the developer tools protocol (no script of a page sees a user agent shadow root): its center and bottom, and the shadow tree it is in. */
async function nativeBox(wc: WebContents): Promise<{ x: number; y: number; bottom: number; shadow: string } | null> {
  wc.debugger.attach('1.3')
  try {
    const { root } = (await wc.debugger.sendCommand('DOM.getDocument', { depth: -1, pierce: true })) as { root: DomNode }
    let input: DomNode | null = null
    let shadow = ''
    const outline = (node: DomNode): string => `${node.localName}${node.children?.length ? `(${node.children.filter((child) => child.localName).map(outline).join(',')})` : ''}`
    const walk = (node: DomNode, inside: boolean): void => {
      if (node.attributes?.includes('json-formatter-container') && node.shadowRoots) shadow = node.shadowRoots.map((shadowRoot) => `${shadowRoot.shadowRootType}:${(shadowRoot.children ?? []).map(outline).join(',')}`).join(';')
      if (inside && node.localName === 'input') input = node
      const enters = inside || !!node.attributes?.includes('json-formatter-container')
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) walk(child, enters)
    }
    walk(root, false)
    const found = input as DomNode | null
    if (!found) return null
    const { model } = (await wc.debugger.sendCommand('DOM.getBoxModel', { nodeId: found.nodeId })) as { model: { content: number[] } }
    const [x1, y1, , , x3, y3] = model.content as [number, number, number, number, number, number]
    return { x: Math.round((x1 + x3) / 2), y: Math.round((y1 + y3) / 2), bottom: y3, shadow }
  } finally {
    wc.debugger.detach()
  }
}

export async function smokeJsonView(ctx: SmokeContext, check: Check): Promise<void> {
  const { browser, store } = ctx
  const server = createServer((req, res) => {
    const answer = ANSWERS[(req.url ?? '/').split('?')[0]!]
    if (!answer) return void res.writeHead(404).end()
    res.setHeader('content-type', answer.type)
    if (answer.policy) res.setHeader('content-security-policy', answer.policy)
    res.end(answer.body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  const previousSpace = store.get().activeSpaceId
  const viewerBefore = store.get().settings.jsonViewer
  browser.dispatch({ type: 'settings/update', patch: { jsonViewer: false } })
  browser.dispatch({ type: 'space/create', name: 'JSON', emoji: '🧾', hue: 40 })
  const spaceId = store.get().activeSpaceId

  const wcOf = (url: string) => allWebContents.getAllWebContents().find((w) => w.getURL() === url && !w.isDestroyed())
  const describe = (wc: WebContents) => wc.executeJavaScript(DESCRIBE) as Promise<Described>
  const openTab = async (url: string): Promise<WebContents> => {
    browser.dispatch({ type: 'tab/open', url, spaceId })
    await waitFor(() => wcOf(url) !== undefined && !wcOf(url)!.isLoading())
    return wcOf(url)!
  }
  /** The page once the viewer is in it, or as it is after five seconds. */
  const viewed = async (wc: WebContents): Promise<Described> => {
    await waitFor(async () => (await describe(wc)).viewer, 5000)
    return describe(wc)
  }
  /** Two frames of the page: what changed is laid out and painted, so a click lands on it. */
  const painted = (wc: WebContents) => wc.executeJavaScript('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))')
  const click = async (wc: WebContents, x: number, y: number) => {
    await painted(wc)
    wc.sendInputEvent({ type: 'mouseMove', x, y })
    wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
    wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
  }
  const chooseMode = async (wc: WebContents, index: 0 | 1) => {
    await wc.executeJavaScript(`document.querySelectorAll('.jv-seg button')[${index}]?.click()`)
  }
  const summary = (page: Described) => JSON.stringify({ ...page, text: page.text?.slice(0, 40), tree: page.tree.slice(0, 60) })
  const shows = (page: Described) => page.viewer && page.styled && page.preShown === false && page.boxShown !== true && page.tree.includes('12345678901234567890')

  try {
    // ---- the document Chromium makes, the viewer off ----
    const wc = await openTab(`${base}/api`)
    const bare = await describe(wc)
    check('json-view: off, an application/json answer over HTTP is Chromium’s text with its formatter next to it', !bare.viewer && bare.contentType === 'application/json' && bare.body.join() === 'pre,div.json-formatter-container' && bare.text === SOURCE, summary(bare))
    const box = await nativeBox(wc)
    check('json-view: Chromium’s box is a checkbox in a user agent shadow root of the formatter', !!box && box.shadow.startsWith('user-agent:'), JSON.stringify(box))

    // ---- on, then the page loaded again, as a person would ----
    browser.dispatch({ type: 'settings/update', patch: { jsonViewer: true } })
    let reloaded = false
    wc.once('did-finish-load', () => (reloaded = true))
    wc.reload()
    await waitFor(() => reloaded)
    const on = await viewed(wc)
    check('json-view: on, the viewer is shown over HTTP after a reload, styled, with Chromium’s text and box hidden', shows(on), summary(on))

    await chooseMode(wc, 1)
    const raw = await describe(wc)
    check('json-view: « Brut » shows the text as it came, and Chromium’s box again', raw.preShown === true && raw.boxShown === true && raw.text === SOURCE, summary(raw))
    const rawBox = await nativeBox(wc)
    // A window of text far shorter than its content: the bar must stay in sight, under Chromium's box, wherever the page is scrolled to.
    // The numbers are read twice, at once and two frames later, and both go to the log with what the page was: a failure says where it comes from.
    const placed = (await wc.executeJavaScript(`(async () => {
      const pre = document.querySelector('body > pre')
      const bar = document.querySelector('.jv-bar')
      const read = () => ({ top: bar.getBoundingClientRect().top, y: scrollY })
      pre.style.minHeight = '300vh'
      window.scrollTo(0, document.documentElement.scrollHeight)
      const atOnce = read()
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      const painted = read()
      const style = getComputedStyle(bar)
      const page = { inner: [innerWidth, innerHeight], screen: [screen.availWidth, screen.availHeight], scroll: document.documentElement.scrollHeight, body: document.body.getBoundingClientRect().height, jv: getComputedStyle(document.querySelector('.jv')).display, bar: [style.position, style.top, style.marginTop, bar.offsetHeight], visibility: document.visibilityState }
      window.scrollTo(0, 0)
      pre.style.minHeight = ''
      return { atOnce, painted, page }
    })()`)) as { atOnce: { top: number; y: number }; painted: { top: number; y: number }; page: unknown }
    const barTop = placed.atOnce.top
    check('json-view: in « Brut », at the end of a long text, the bar is still at the top, under Chromium’s box', !!rawBox && barTop >= rawBox.bottom && barTop < 80, JSON.stringify({ ...placed, box: rawBox }))
    if (rawBox) await click(wc, rawBox.x, rawBox.y)
    await waitFor(async () => (await describe(wc)).text !== SOURCE, 3000)
    const pretty = await describe(wc)
    check('json-view: in « Brut », Chromium’s box still works: ticked, it indents the text', !!pretty.text && pretty.text !== SOURCE && pretty.text.includes('\n'), summary(pretty))
    await chooseMode(wc, 0)
    const back = await describe(wc)
    check('json-view: back to « Formaté » with the box ticked, the tree is the one of the answer and Chromium’s box is hidden', shows(back), summary(back))

    // ---- the other answers ----
    for (const [path, what] of [['/strict', 'under a default-src \'self\' policy'], ['/problem', 'for a +json type'], ['/data.json', 'for a plain text named .json']] as const) {
      const page = await viewed(await openTab(`${base}${path}`))
      check(`json-view: the viewer is shown ${what}`, shows(page), summary(page))
    }
    const bad = await openTab(`${base}/bad`)
    const bandTop = () => bad.executeJavaScript(`document.querySelector('.jv-band')?.getBoundingClientRect().top ?? null`) as Promise<number | null>
    await waitFor(async () => (await bandTop()) !== null, 5000)
    const [top, badBox] = [await bandTop(), await nativeBox(bad)]
    check('json-view: the band of a JSON that is not valid starts under Chromium’s box, which stays', top !== null && !!badBox && top >= badBox.bottom, JSON.stringify({ top, box: badBox }))

    for (const path of ['/page', '/copy']) {
      const html = await openTab(`${base}${path}`)
      // A JSON page loaded after it and shown: the viewer has had more than the time it takes to look at the HTML one.
      await viewed(await openTab(`${base}/api?after=${path.slice(1)}`))
      const page = await describe(html)
      check(`json-view: an HTML page is left alone (${path})`, !page.viewer && page.preShown === true, summary(page))
    }
  } finally {
    browser.dispatch({ type: 'settings/update', patch: { jsonViewer: viewerBefore } })
    for (const tab of store.get().tabs.filter((t) => t.spaceId === spaceId)) browser.dispatch({ type: 'tab/close', id: tab.id })
    browser.dispatch({ type: 'space/select', id: previousSpace })
    browser.dispatch({ type: 'space/delete', id: spaceId })
    // Not awaited: the browser keeps its connections open, and the close would wait for them.
    server.close()
    server.closeAllConnections()
  }
}

/** `LUCIUM_SMOKE_ONLY=json-view`: only these checks. */
export async function runJsonViewSmoke(ctx: SmokeContext): Promise<number> {
  const checks: Array<{ name: string; ok: boolean; detail?: string }> = []
  try {
    await smokeJsonView(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeJsonView ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_JSON_VIEW ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
