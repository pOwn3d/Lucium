// @vitest-environment happy-dom
// Copy, paste and right click given back to a site: the host rule, the choice in the state, the tool a page of that site carries, and the script
// itself against the handlers a blocking page puts. The propagation between the isolated world and the page's is Chromium's: not measured here.

import { afterEach, describe, expect, it } from 'vitest'
import { COPY_UNBLOCK_SCRIPTS, cleanSiteCopyUnblock, isCopyUnblocked, withCopyUnblock } from './copy-unblock'
import { pageToolsFor } from './page-tools-for'
import { changedSettings, createPrivateState, inheritedSettings, privateAction } from './private-window'
import { createInitialState, reduce } from './sidebar'
import { clampSettings } from './sidebar-state'

let counter = 0
const ctx = { now: 1, newId: () => `id${++counter}` }

describe('the host rule', () => {
  it('covers the exact host of the listed site and no other', () => {
    const list = withCopyUnblock([], 'https://shop.example/article', true)
    expect(list).toEqual(['shop.example'])
    expect(isCopyUnblocked(list, 'http://shop.example/other?q=1')).toBe(true)
    for (const url of ['https://news.example/', 'https://www.shop.example/', 'https://notshop.example/', 'https://shop.example.evil.test/', 'https://evil.test/?u=https://shop.example/', 'file:///shop.example', 'lucium://settings']) {
      expect(isCopyUnblocked(list, url), url).toBe(false)
    }
  })

  it('takes a site back out, and keeps nothing a saved file should not hold', () => {
    expect(withCopyUnblock(['shop.example', 'news.example'], 'shop.example', false)).toEqual(['news.example'])
    expect(cleanSiteCopyUnblock(['Shop.Example', 'shop.example', 'not a host', 7])).toEqual(['shop.example'])
    expect(cleanSiteCopyUnblock({ 'shop.example': true })).toEqual([])
  })
})

describe('the choice in the state', () => {
  const start = () => createInitialState(ctx)

  it('is empty by default, remembered for the site, and removable', () => {
    let state = start()
    expect(state.settings.siteCopyUnblock).toEqual([])
    state = reduce(state, { type: 'copyunblock/site', site: 'https://shop.example/a', on: true }, ctx)
    expect(state.settings.siteCopyUnblock).toEqual(['shop.example'])
    expect(clampSettings(JSON.parse(JSON.stringify(state.settings))).siteCopyUnblock).toEqual(['shop.example'])
    state = reduce(state, { type: 'copyunblock/site', site: 'shop.example', on: false }, ctx)
    expect(state.settings.siteCopyUnblock).toEqual([])
  })

  it('takes nothing but a real true, keeps nothing from a private tab, and is allowed in a private window', () => {
    const state = start()
    expect(reduce(state, { type: 'copyunblock/site', site: 'shop.example', on: 'yes' as unknown as boolean }, ctx)).toBe(state)
    const opened = reduce(state, { type: 'tab/open', url: 'https://secret.example/', private: true }, ctx)
    const tabId = opened.tabs.at(-1)!.id
    expect(reduce(opened, { type: 'copyunblock/site', site: 'secret.example', on: true, tabId }, ctx).settings.siteCopyUnblock).toEqual([])
    expect(privateAction({ type: 'copyunblock/site', site: 'shop.example', on: true })).not.toBeNull()
  })

  it('arms the tool on the listed site only', () => {
    const { settings } = reduce(start(), { type: 'copyunblock/site', site: 'shop.example', on: true }, ctx)
    expect(pageToolsFor(settings, 'https://shop.example/', false).copyUnblock).toBe(true)
    expect(pageToolsFor(settings, 'https://news.example/', false).copyUnblock).toBe(false)
    expect(pageToolsFor(start().settings, 'https://shop.example/', false).copyUnblock).toBe(false)
  })
})

describe('private browsing', () => {
  const main = () => reduce(createInitialState(ctx), { type: 'copyunblock/site', site: 'shop.example', on: true }, ctx)

  it('gives a private window a list of its own, empty when it opens, that the main window does not write over', () => {
    let state = createPrivateState(main(), ctx)
    expect(state.settings.siteCopyUnblock).toEqual([])
    state = reduce(state, { type: 'copyunblock/site', site: 'bank.example', on: true }, ctx)
    const followed = changedSettings(state.settings, inheritedSettings(main().settings))
    expect(followed).not.toHaveProperty('siteCopyUnblock')
  })

  it('arms nothing in a private tab of a normal window, whatever the list says', () => {
    const { settings } = main()
    expect(pageToolsFor(settings, 'https://shop.example/', false, false, true).copyUnblock).toBe(false)
    // A private window is not a private tab: nothing is remembered there, and the choice made in that window applies.
    expect(pageToolsFor(settings, 'https://shop.example/', false, false).copyUnblock).toBe(true)
  })
})

describe('the script in the page', () => {
  const run = (code: string) => new Function(code)()
  const cleanups: Array<() => void> = []
  afterEach(() => {
    run(COPY_UNBLOCK_SCRIPTS.uninstall)
    for (const cleanup of cleanups.splice(0)) cleanup()
  })

  /** A handler a blocking page puts, at `target`; it cancels the event and counts that it ran. */
  function block(target: EventTarget, type: string, capture = false) {
    const seen = { n: 0 }
    const handler = (event: Event) => {
      seen.n++
      event.preventDefault()
    }
    target.addEventListener(type, handler, capture)
    cleanups.push(() => target.removeEventListener(type, handler, capture))
    return seen
  }
  const fire = (event: Event) => {
    const allowed = document.body.dispatchEvent(event)
    return { allowed }
  }
  const plain = (type: string) => new Event(type, { bubbles: true, cancelable: true })
  const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })

  it('lets copy, cut, paste, selection and the right click happen, whatever the page cancels', () => {
    run(COPY_UNBLOCK_SCRIPTS.install('n'))
    for (const type of ['contextmenu', 'copy', 'cut', 'paste', 'selectstart']) {
      const onDocument = block(document, type)
      const onBody = block(document.body, type)
      // A window listener added after the tool, in the capture phase: the earliest a later script can be.
      const onWindow = block(window, type, true)
      expect(fire(plain(type)).allowed, type).toBe(true)
      expect([onDocument.n, onBody.n, onWindow.n], type).toEqual([0, 0, 0])
    }
  })

  it('stops the blocked shortcuts and a blocked paste, and leaves the other keys and inputs to the page', () => {
    run(COPY_UNBLOCK_SCRIPTS.install('n'))
    const keys = block(document, 'keydown')
    for (const init of [{ key: 'c', metaKey: true }, { key: 'x', ctrlKey: true }, { key: 'v', metaKey: true }, { key: 'V', metaKey: true, shiftKey: true }, { key: 'a', metaKey: true }]) {
      expect(fire(key(init)).allowed, JSON.stringify(init)).toBe(true)
    }
    expect(keys.n).toBe(0)
    for (const init of [{ key: 'c' }, { key: 'k', metaKey: true }, { key: 'c', metaKey: true, shiftKey: true }, { key: 'v', ctrlKey: true, altKey: true }]) fire(key(init))
    expect(keys.n).toBe(4)
    const inputs = block(document, 'beforeinput')
    const input = (inputType: string) => new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType })
    expect(fire(input('insertFromPaste')).allowed).toBe(true)
    fire(input('insertText'))
    expect(inputs.n).toBe(1)
  })

  it('keeps the right button from the page without hiding it from the window listeners of the other tools', () => {
    run(COPY_UNBLOCK_SCRIPTS.install('n'))
    const gestures = block(window, 'mousedown', true)
    const page = block(document, 'mousedown')
    fire(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 2 }))
    expect([gestures.n, page.n]).toEqual([1, 0])
    fire(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }))
    expect([gestures.n, page.n]).toEqual([2, 1])
  })

  it('gives everything back to the page when it is taken out, and writes nothing in its document', () => {
    run(COPY_UNBLOCK_SCRIPTS.install('n'))
    run(COPY_UNBLOCK_SCRIPTS.install('n'))
    // The style sheet is inserted by the engine: one the script wrote would be refused by a strict Content-Security-Policy.
    expect(document.querySelectorAll('style')).toHaveLength(0)
    run(COPY_UNBLOCK_SCRIPTS.uninstall)
    const page = block(document, 'contextmenu')
    expect(fire(plain('contextmenu')).allowed).toBe(false)
    expect(page.n).toBe(1)
  })
})
