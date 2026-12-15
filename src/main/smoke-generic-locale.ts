// The engine check of the generic time zone and language of the strict mode (LUC-617, study docs/etude-mode-strict-fuseau-langue.md): with the
// option on, the tabs of Lucium itself read UTC and en-US from the first line of each document, in the page, a frame of the same site, a `srcdoc`, a
// frame of another site and dedicated workers; a site left out reads its real values, before and after a protected one; the user agent is unchanged;
// with the option off, nothing changes. It drives the real engine through the settings, as the user does. Not part of the chain: it opens tabs of the
// smoke profile and a local server (127.0.0.1 and localhost). Run it alone, with LUCIUM_SMOKE_ONLY=generic-locale.

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { webContents as allWebContents, type WebContents, type WebFrameMain } from 'electron'
import type { Settings } from '@shared/model'
import type { SmokeContext } from './smoke'
import { closeLeftoverPanels, noteCheck, recorderOf, waiterOf, type CheckFn, type CheckRecord } from './smoke-kit'
import { settled } from './smoke-probe-kit'
import { classify, FRAME_PAGE, NAV_PAGE, pagePage, short, WORKER_SOURCE, type Reading } from './smoke-tz-locale-kit'

type Readings = Record<string, Partial<Reading> | null>

export async function smokeGenericLocale(ctx: SmokeContext, check: CheckFn): Promise<void> {
  const { browser, store, engine } = ctx
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x')
    const host = req.headers.host ?? ''
    const port = host.split(':')[1] ?? ''
    const other = host.startsWith('localhost') ? `http://127.0.0.1:${port}` : `http://localhost:${port}`
    res.setHeader('cache-control', 'no-store')
    const send = (type: string, body: string): void => {
      res.setHeader('content-type', `${type}; charset=utf-8`)
      res.end(body)
    }
    if (url.pathname === '/page') return send('text/html', pagePage(other))
    if (url.pathname === '/frame') return send('text/html', FRAME_PAGE)
    if (url.pathname === '/nav') return send('text/html', NAV_PAGE)
    if (url.pathname === '/worker.js') return send('text/javascript', WORKER_SOURCE)
    res.statusCode = 204
    res.end()
  })
  await new Promise<void>((resolve) => server.listen(0, resolve))
  const port = (server.address() as AddressInfo).port
  // `localhost` is the protected site; `127.0.0.1` is the other site of the frames, and the site left out of the navigation checks.
  const A = `http://localhost:${port}`
  const B = `http://127.0.0.1:${port}`
  const waitFor = waiterOf(8000, 60)
  const startTabs = new Set(store.get().tabs.map((t) => t.id))
  const before = store.get().settings
  const prior: Partial<Settings> = { reduceFingerprint: before.reduceFingerprint, fingerprintStrict: before.fingerprintStrict, fingerprintGenericLocale: before.fingerprintGenericLocale, fingerprintExceptions: before.fingerprintExceptions }
  const set = (patch: Partial<Settings>): void => browser.dispatch({ type: 'settings/update', patch })

  const wcOf = (tabId: string): WebContents | undefined => {
    const number = engine.tabNumberOf(tabId)
    return number === undefined ? undefined : (allWebContents.fromId(number) ?? undefined)
  }
  const titleOf = (tabId: string): string => store.get().tabs.find((t) => t.id === tabId)?.title ?? ''
  const evaluate = (target: { executeJavaScript(code: string): Promise<unknown> }, script: string): Promise<unknown> => settled(target.executeJavaScript(script), (why) => `the script: ${why}`, 10_000)
  const parse = (value: unknown): Partial<Reading> | null => {
    if (typeof value === 'object' && value !== null) return value as Partial<Reading>
    if (typeof value !== 'string') return null
    try {
      return JSON.parse(value) as Partial<Reading>
    } catch {
      // A sentence (a script that failed) is not a reading: the check says it in its detail.
      return null
    }
  }
  /** Opens the page of every surface in a new tab and reads each of them, first lines included. */
  const measure = async (): Promise<{ read: Readings; why: string }> => {
    browser.dispatch({ type: 'tab/open', url: `${A}/page` })
    const tab = store.get().tabs.at(-1)!
    const loaded = (await waitFor(() => wcOf(tab.id) !== undefined)) && (await waitFor(() => titleOf(tab.id) === 'tz-locale'))
    const wc = wcOf(tab.id)
    if (!loaded || !wc) return { read: {}, why: `the page did not load: title "${titleOf(tab.id)}"` }
    const frameOf = (src: string): WebFrameMain | undefined => wc.mainFrame.frames.find((frame) => frame.url.endsWith(`/frame?src=${src}`))
    // Both frames are there and have read their first line.
    await waitFor(async () => frameOf('same') !== undefined && frameOf('cross') !== undefined && (await evaluate(frameOf('same')!, 'typeof window.__first')) === 'object' && (await evaluate(frameOf('cross')!, 'typeof window.__first')) === 'object')
    const read: Readings = {
      'page (first line)': parse(await evaluate(wc, 'window.__first')),
      page: parse(await evaluate(wc, 'window.__json()')),
      srcdoc: parse(await evaluate(wc, 'window.__srcdoc()')),
      'worker kept from the load': parse(await evaluate(wc, 'window.__earlyRead()')),
      'new worker': parse(await evaluate(wc, 'window.__worker()'))
    }
    for (const src of ['same', 'cross']) {
      const frame = frameOf(src)
      read[`frame ${src} (first line)`] = frame ? parse(await evaluate(frame, 'window.__first')) : null
      read[`frame ${src}`] = frame ? parse(await evaluate(frame, 'window.__json()')) : null
    }
    return { read, why: '' }
  }
  /** Navigates one tab and answers what the first script of the new document read. */
  const firstRead = async (tabId: string, url: string): Promise<Partial<Reading> | null> => {
    const wc = wcOf(tabId)
    if (!wc) return null
    // A navigation the page starts itself, as a link does: the engine hears its start like any other.
    await evaluate(wc, `location.href = ${JSON.stringify(url)}`)
    await waitFor(() => wc.getURL() === url && !wc.isLoading())
    return parse(await evaluate(wc, 'window.__first'))
  }
  const verdicts = (read: Readings, real: Readings): string => Object.entries(read).map(([place, reading]) => `${place}: ${classify(reading, real[place] ?? real['page'])} (${short(reading)})`).join('; ')

  try {
    // The control: the strict mode alone leaves the time zone and the language as they are.
    set({ reduceFingerprint: true, fingerprintStrict: true, fingerprintGenericLocale: false, fingerprintExceptions: [] })
    const control = await measure()
    const realPage = control.read['page']
    const realOk = realPage !== null && realPage !== undefined && typeof realPage.tz === 'string'
    check('generic locale (control): with the option off, every surface reads the values of the machine', realOk && Object.values(control.read).every((r) => classify(r, realPage) === 'real'), control.why || verdicts(control.read, control.read))
    const tellsZone = realOk && realPage.tz !== 'UTC' && realPage.lang !== 'en-US'
    check('generic locale (control): this machine is not already in UTC and en-US, so the checks below can tell', tellsZone, `the machine reads ${short(realPage)}`)

    set({ fingerprintGenericLocale: true })
    const on = await measure()
    const notOverride = Object.entries(on.read).filter(([, r]) => classify(r, realPage) !== 'override')
    check('generic locale: with the option on, the page, its frames (same site, srcdoc, other site) and its dedicated workers read UTC and en-US, from their first line', on.why === '' && notOverride.length === 0, on.why || verdicts(on.read, control.read))
    check('generic locale: ...and the user agent of the page and of its frames is unchanged', ['page', 'frame same', 'frame cross'].every((place) => on.read[place]?.ua !== undefined && on.read[place]?.ua === control.read[place]?.ua), ['page', 'frame same', 'frame cross'].map((place) => `${place}: ${on.read[place]?.ua === control.read[place]?.ua ? 'same' : 'changed'}`).join(', '))

    // Protected → left out → protected, four times, in the same tab: the first line of each document reads what its site gets.
    set({ fingerprintExceptions: ['127.0.0.1'] })
    browser.dispatch({ type: 'tab/open', url: `${A}/nav?n=0` })
    const tab = store.get().tabs.at(-1)!
    await waitFor(() => titleOf(tab.id) === 'nav')
    const rounds: string[] = []
    let lost = 0
    for (let n = 1; n <= 4; n++) {
      const left = await firstRead(tab.id, `${B}/nav?n=${n}`)
      const back = await firstRead(tab.id, `${A}/nav?n=${n}`)
      const leftVerdict = classify(left, realPage)
      const backVerdict = classify(back, realPage)
      if (leftVerdict !== 'real' || backVerdict !== 'override') lost++
      rounds.push(`${n}: left out ${leftVerdict}, protected ${backVerdict}`)
    }
    check('generic locale: a site left out reads its real values at its first line, and the protected site its generic ones again, 4 round trips out of 4', lost === 0, rounds.join('; '))

    set({ fingerprintGenericLocale: false, fingerprintExceptions: [] })
    const off = await measure()
    check('generic locale: with the option off again, the next page reads the values of the machine', off.why === '' && classify(off.read['page (first line)'] ?? null, realPage) === 'real', off.why || verdicts(off.read, control.read))
  } catch (error) {
    check('generic locale: the checks ran to the end', false, String((error as Error)?.stack ?? error))
  } finally {
    closeLeftoverPanels(browser)
    for (const t of store.get().tabs) if (!startTabs.has(t.id)) browser.dispatch({ type: 'tab/close', id: t.id })
    set(prior)
    server.close()
    server.closeAllConnections()
  }
}

/** `LUCIUM_SMOKE_ONLY=generic-locale`: only these checks, with their own report. */
export async function runGenericLocaleSmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  try {
    await smokeGenericLocale(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeGenericLocale ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_GENERIC_LOCALE ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
