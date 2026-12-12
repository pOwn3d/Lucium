import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from 'node:util'
import type { BrowserWindow, MenuItemConstructorOptions } from 'electron'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { launchPlan, openInOtherBrowser, otherBrowsers, type LaunchPlan, type OtherBrowserDeps } from './other-browser'

vi.mock('electron', () => ({ dialog: {}, Menu: {}, app: {} }))

const folders: string[] = []
const temp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'lucium-other-'))
  folders.push(dir)
  return dir
}
afterEach(() => {
  vi.restoreAllMocks()
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const application = (folder: string, file: string, id: string, name: string): void => {
  const contents = join(folder, file, 'Contents')
  mkdirSync(contents, { recursive: true })
  writeFileSync(
    join(contents, 'Info.plist'),
    `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleName</key><string>${name}</string></dict></plist>`
  )
}

describe('otherBrowsers', () => {
  it('lists the known browsers of the folders of applications, each channel apart, and writes nothing there', async () => {
    const apps = temp()
    application(apps, 'Dev.app', 'org.mozilla.firefoxdeveloperedition', 'Gecko Dev')
    application(apps, 'Stable.app', 'org.mozilla.firefox', 'Gecko')
    application(apps, 'Blink.app', 'com.google.Chrome', 'Blink')
    application(apps, 'Editor.app', 'org.example.editor', 'Editor')
    const before = readdirSync(apps, { recursive: true }).sort()

    expect(await otherBrowsers({ platform: 'darwin', home: apps, appFolders: [apps] })).toEqual([
      { name: 'Blink', target: 'com.google.Chrome' },
      { name: 'Gecko', target: 'org.mozilla.firefox' },
      { name: 'Gecko Dev', target: 'org.mozilla.firefoxdeveloperedition' }
    ])
    expect(readdirSync(apps, { recursive: true }).sort()).toEqual(before)
  })

  it('gives on Linux the desktop entry that names each browser', async () => {
    const entries = temp()
    writeFileSync(join(entries, 'firefox.desktop'), '[Desktop Entry]\nName=Gecko\n')
    expect(await otherBrowsers({ platform: 'linux', home: entries, entryFolders: [entries] })).toEqual([{ name: 'Gecko', target: join(entries, 'firefox.desktop') }])
  })

  it('gives on Windows the executable the registry names, in the order of the list', async () => {
    const windows = vi.fn(async () => new Map([
      ['firefox', { display: 'Gecko', short: 'Gecko', path: 'C:\\F\\firefox.exe' }],
      ['chrome', { display: 'Blink', short: 'Blink', path: 'C:\\C\\chrome.exe' }]
    ]))
    expect(await otherBrowsers({ platform: 'win32', home: 'C:\\Users\\a', windows })).toEqual([
      { name: 'Blink', target: 'C:\\C\\chrome.exe' },
      { name: 'Gecko', target: 'C:\\F\\firefox.exe' }
    ])
  })
})

describe('launchPlan', () => {
  const address = 'https://example.org/?a=1&b=2'

  it('hands the address over as one argument on each system, without a shell', () => {
    expect(launchPlan('darwin', 'com.google.Chrome', address, '/Users/a')).toEqual({ command: '/usr/bin/open', args: ['-b', 'com.google.Chrome', address], options: { cwd: '/Users/a', awaitExit: true } })
    expect(launchPlan('linux', '/usr/share/applications/firefox.desktop', address, '/home/a')).toEqual({ command: '/usr/bin/gio', args: ['launch', '/usr/share/applications/firefox.desktop', address], options: { cwd: '/home/a', awaitExit: true } })
    expect(launchPlan('win32', 'C:\\Program Files\\B\\b.exe', address, 'C:\\Users\\a')).toEqual({ command: 'C:\\Program Files\\B\\b.exe', args: [address], options: { cwd: 'C:\\Program Files\\B', awaitExit: false } })
  })
})

describe('openInOtherBrowser', () => {
  const win = { isDestroyed: () => false } as BrowserWindow
  const host = (isPrivate = false) => ({ isPrivate: () => isPrivate, showToast: vi.fn<(message: string) => void>() })

  function fake(overrides: Partial<OtherBrowserDeps> = {}) {
    const launched: LaunchPlan[] = []
    let menu: MenuItemConstructorOptions[] = []
    const deps: OtherBrowserDeps = {
      platform: 'darwin',
      home: '/Users/a',
      detect: vi.fn(async () => [{ name: 'Blink', target: 'com.google.Chrome' }]),
      launch: vi.fn(async (plan) => void launched.push(plan)),
      popup: (items) => void (menu = items),
      confirmPrivate: vi.fn(async () => true),
      ...overrides
    }
    /** Clicks a browser of the menu and lets what it starts end. */
    const choose = async (name: string): Promise<void> => {
      const item = menu.find((entry) => entry.label === name)
      ;(item?.click as () => void)()
      await new Promise((resolve) => setImmediate(resolve))
    }
    return { deps, launched, choose, labels: () => menu.map((entry) => entry.label) }
  }

  it('offers the browsers found and starts the chosen one on the address, with no question for an ordinary tab', async () => {
    const { deps, launched, choose, labels } = fake()
    await openInOtherBrowser(host(), win, { url: 'https://example.org/x' }, deps)
    expect(labels()).toEqual([t('other-browser.heading'), 'Blink'])
    expect(launched).toEqual([])
    await choose('Blink')
    expect(launched.map((plan) => plan.args)).toEqual([['-b', 'com.google.Chrome', 'https://example.org/x']])
    expect(deps.confirmPrivate).not.toHaveBeenCalled()
  })

  it.each([
    ['a private tab', false, true],
    ['a private window', true, false]
  ])('asks before the address of %s leaves, and keeps it on a no', async (_case, privateWindow, privateTab) => {
    const { deps, launched, choose } = fake({ confirmPrivate: vi.fn(async () => false) })
    await openInOtherBrowser(host(privateWindow), win, { url: 'https://example.org/', private: privateTab }, deps)
    await choose('Blink')
    expect(deps.confirmPrivate).toHaveBeenCalledWith(win, 'Blink')
    expect(launched).toEqual([])
  })

  it('starts the browser once a private page is agreed to', async () => {
    const { deps, launched, choose } = fake()
    await openInOtherBrowser(host(), win, { url: 'https://example.org/', private: true }, deps)
    await choose('Blink')
    expect(deps.confirmPrivate).toHaveBeenCalledTimes(1)
    expect(launched).toHaveLength(1)
  })

  it('looks for nothing and says why for an address that is not a web page', async () => {
    const { deps } = fake()
    const at = host()
    await openInOtherBrowser(at, win, { url: 'file:///etc/passwd' }, deps)
    expect(deps.detect).not.toHaveBeenCalled()
    expect(at.showToast).toHaveBeenCalledWith(t('other-browser.not-a-web-page'))
  })

  it('says that no browser was found, and logs a search that failed', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const none = host()
    await openInOtherBrowser(none, win, { url: 'https://example.org/' }, fake({ detect: async () => [] }).deps)
    expect(none.showToast).toHaveBeenCalledWith(t('other-browser.none'))
    expect(logged).not.toHaveBeenCalled()

    const failed = host()
    await openInOtherBrowser(failed, win, { url: 'https://example.org/' }, fake({ detect: async () => Promise.reject(new Error('registry')) }).deps)
    expect(failed.showToast).toHaveBeenCalledWith(t('other-browser.none'))
    expect(logged).toHaveBeenCalledTimes(1)
  })

  it('says and logs that the browser could not be started, without the address', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    // What Node gives for a program that cannot be spawned: the arguments are on the error itself.
    const failure = Object.assign(new Error('spawn /usr/bin/open ENOENT'), { spawnargs: ['-b', 'com.google.Chrome', 'https://example.org/secret-path'] })
    const { deps, choose } = fake({ launch: async () => Promise.reject(failure) })
    const at = host()
    await openInOtherBrowser(at, win, { url: 'https://example.org/secret-path' }, deps)
    await choose('Blink')
    expect(at.showToast).toHaveBeenCalledWith(t('other-browser.failed', { browser: 'Blink' }))
    expect(logged).toHaveBeenCalledTimes(1)
    expect(inspect(logged.mock.calls[0])).toContain('ENOENT')
    expect(inspect(logged.mock.calls[0])).not.toContain('secret-path')
  })
})
