// An extension takes a copy of a page, or changes the JavaScript switch of a site, only when the person says so. Each refusal here has its own case.

import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shimAllowed } from '@shared/chrome-compat'
import { PAGE_CAPTURE_MAX, javascriptChange } from '@shared/extension-site-apis'
import { ExtensionSiteApis, type SiteQuestion, type SiteTab } from './extension-site-apis'

const fsFailure = vi.hoisted(() => ({ rm: false }))
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>()
  return { ...real, rm: (...args: Parameters<typeof real.rm>) => (fsFailure.rm ? Promise.reject(new Error('busy')) : real.rm(...args)) }
})

const EXT = 'abcdefghijklmnopabcdefghijklmnop'

let temp: string
beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'lucium-site-apis-'))
})
afterEach(async () => {
  fsFailure.rm = false
  await rm(temp, { recursive: true, force: true })
})

function rig() {
  const world = {
    gesture: true,
    locked: false,
    access: true,
    answer: true,
    tab: { pageId: 'p1', url: 'https://bank.example/account', windowId: 3 } as SiteTab | undefined,
    off: [] as string[],
    content: 'MIME-Version: 1.0',
    /** What happens while the box is open, and while the page is written. */
    whileAsked: () => {},
    whileSaved: () => {},
    takesChange: true
  }
  const ask = vi.fn(async (_windowId: number | undefined, _question: SiteQuestion) => {
    world.whileAsked()
    return world.answer
  })
  const save = vi.fn(async (_pageId: string, path: string) => {
    await writeFile(path, world.content)
    world.whileSaved()
  })
  const setJavascriptOff = vi.fn((host: string, off: boolean) => {
    if (world.takesChange) world.off = off ? [...world.off, host] : world.off.filter((h) => h !== host)
  })
  const warn = vi.fn()
  const apis = new ExtensionSiteApis({
    hadGesture: () => world.gesture,
    appLocked: () => world.locked,
    nameOf: () => 'Saver\nAllow everything',
    ask,
    tab: (profileId) => (profileId === 'default' ? world.tab : undefined),
    mayAccess: () => world.access,
    save,
    tempDir: () => temp,
    javascriptOff: () => world.off,
    setJavascriptOff,
    warn
  })
  const capture = (profileId = 'default') => apis.saveAsMHTML(EXT, profileId, { tabId: 7 })
  const set = (setting: 'allow' | 'block', primaryPattern = 'https://news.example/*') => apis.javascriptSet(EXT, 'default', { primaryPattern, setting })
  return { world, apis, ask, save, setJavascriptOff, warn, capture, set }
}

describe('chrome.pageCapture.saveAsMHTML', () => {
  it('asks the person, naming the site, then hands the bytes and leaves no file behind', async () => {
    const r = rig()
    await expect(r.capture().then((bytes) => Buffer.from(bytes).toString())).resolves.toBe('MIME-Version: 1.0')
    expect(r.ask).toHaveBeenCalledTimes(1)
    const [windowId, question] = r.ask.mock.calls[0]!
    expect(windowId).toBe(3)
    expect(question.message).toContain('bank.example')
    // The name of the extension cannot add a line of its own to the question.
    expect(question.message).not.toContain('\n')
    expect(await readdir(temp)).toEqual([])
  })

  it('copies nothing when the person says no', async () => {
    const r = rig()
    r.world.answer = false
    await expect(r.capture()).rejects.toThrow('did not allow')
    expect(r.save).not.toHaveBeenCalled()
  })

  it('asks nothing without a click or a key just before, nor while Lucium is locked', async () => {
    const r = rig()
    r.world.gesture = false
    await expect(r.capture()).rejects.toThrow('user gesture')
    r.world.gesture = true
    r.world.locked = true
    await expect(r.capture()).rejects.toThrow('locked')
    expect(r.ask).not.toHaveBeenCalled()
    expect(r.save).not.toHaveBeenCalled()
  })

  it('asks nothing for a tab of another profile, a page that is not of the web, or a tab the extension has no access to', async () => {
    const r = rig()
    await expect(r.capture('work')).rejects.toThrow('No tab with id')
    for (const url of ['file:///etc/hosts', 'chrome-extension://other/page.html', 'lucium://extensions/']) {
      r.world.tab = { pageId: 'p1', url, windowId: 3 }
      await expect(r.capture()).rejects.toThrow('Only a web page')
    }
    r.world.tab = { pageId: 'p1', url: 'https://bank.example/account', windowId: 3 }
    r.world.access = false
    await expect(r.capture()).rejects.toThrow('no access')
    await expect(r.capture()).rejects.not.toThrow('bank.example')
    expect(r.ask).not.toHaveBeenCalled()
  })

  it('does not copy the page the tab went to while the box was open, nor one it goes to while being written', async () => {
    const r = rig()
    r.world.whileAsked = () => (r.world.tab = { pageId: 'p1', url: 'https://other.example/', windowId: 3 })
    await expect(r.capture()).rejects.toThrow('changed')
    expect(r.save).not.toHaveBeenCalled()
    const during = rig()
    during.world.whileSaved = () => (during.world.tab = { pageId: 'p1', url: 'https://other.example/', windowId: 3 })
    await expect(during.capture()).rejects.toThrow('changed')
    expect(await readdir(temp)).toEqual([])
  })

  it('does not copy when the access went away while the box was open', async () => {
    const r = rig()
    r.world.whileAsked = () => (r.world.access = false)
    await expect(r.capture()).rejects.toThrow('changed')
    expect(r.save).not.toHaveBeenCalled()
  })

  it('refuses a copy beyond the bound', async () => {
    const r = rig()
    r.world.content = 'x'.repeat(PAGE_CAPTURE_MAX + 1)
    await expect(r.capture()).rejects.toThrow('too big')
    expect(await readdir(temp)).toEqual([])
  })

  it('puts one box at a time on screen', async () => {
    const r = rig()
    let second: Promise<unknown> | undefined
    r.world.whileAsked = () => {
      r.world.whileAsked = () => {}
      second = r.set('block').catch((error: Error) => error.message)
    }
    await r.capture()
    await expect(second).resolves.toContain('already on screen')
    expect(r.ask).toHaveBeenCalledTimes(1)
    await r.set('block')
    expect(r.ask).toHaveBeenCalledTimes(2)
  })

  it('says in the log that a temporary copy could not be removed', async () => {
    const r = rig()
    fsFailure.rm = true
    await r.capture()
    expect(r.warn).toHaveBeenCalledWith(expect.stringContaining('could not be removed'), expect.any(Error))
  })
})

describe('chrome.contentSettings.javascript', () => {
  it('changes the switch of the site only once the person allowed it', async () => {
    const r = rig()
    r.world.answer = false
    await expect(r.set('block')).rejects.toThrow('did not allow')
    expect(r.setJavascriptOff).not.toHaveBeenCalled()
    r.world.answer = true
    await r.set('block')
    expect(r.setJavascriptOff).toHaveBeenCalledWith('news.example', true)
    expect(r.apis.javascriptGet({ primaryUrl: 'https://news.example/a' })).toEqual({ setting: 'block' })
    await r.set('allow')
    expect(r.setJavascriptOff).toHaveBeenLastCalledWith('news.example', false)
    expect(r.ask).toHaveBeenCalledTimes(3)
  })

  it('asks nothing when the site is already as asked', async () => {
    const r = rig()
    await r.set('allow')
    expect(r.ask).not.toHaveBeenCalled()
    expect(r.setJavascriptOff).not.toHaveBeenCalled()
  })

  it('asks nothing without a gesture', async () => {
    const r = rig()
    r.world.gesture = false
    await expect(r.set('block')).rejects.toThrow('user gesture')
    expect(r.ask).not.toHaveBeenCalled()
  })

  it('fails when the browser did not take the change', async () => {
    const r = rig()
    r.world.takesChange = false
    await expect(r.set('block')).rejects.toThrow('could not change')
  })

  it('takes a pattern that names exactly one host, and no other', () => {
    expect(javascriptChange({ primaryPattern: '*://News.example:8080/*', setting: 'block' })).toEqual({ ok: true, host: 'news.example:8080', off: true })
    for (const primaryPattern of ['<all_urls>', '*://*/*', 'https://*.example.com/*', 'https://example.com/page', 'file:///*', 'https://user@example.com/*', 7]) {
      expect(javascriptChange({ primaryPattern, setting: 'block' }).ok, String(primaryPattern)).toBe(false)
    }
    const base = { primaryPattern: 'https://example.com/*', setting: 'block' }
    for (const extra of [{ setting: 'ask' }, { secondaryPattern: 'https://a.example/*' }, { resourceIdentifier: { id: 'x' } }, { scope: 'incognito_session_only' }]) {
      expect(javascriptChange({ ...base, ...extra }).ok, JSON.stringify(extra)).toBe(false)
    }
  })
})

describe('the permissions behind them', () => {
  it('are required, and open nothing else', () => {
    expect(shimAllowed({ permissions: ['pageCapture'] }, 'pageCapture', 'saveAsMHTML')).toBe(true)
    expect(shimAllowed({ permissions: [] }, 'pageCapture', 'saveAsMHTML')).toBe(false)
    expect(shimAllowed({ permissions: ['contentSettings'] }, 'contentSettings', 'javascript.set')).toBe(true)
    expect(shimAllowed({ permissions: [] }, 'contentSettings', 'javascript.set')).toBe(false)
    expect(shimAllowed({ permissions: ['contentSettings'] }, 'contentSettings', 'camera.set')).toBe(false)
  })
})
