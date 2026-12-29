// The installation of an update with no click (Settings, off by default), on stand-ins of the system: who starts the download, what runs as Lucium ends,
// and above all what does not. The files are real ones of a temporary folder; no installer is run, no window opens, nothing reaches the network.
import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings, type Settings } from '@shared/model'
import { autoInstallOn } from '@shared/platform'
import { feedAnswer, type UpdateOffer } from '@shared/update-check'
import { verifyInstallerFileNow } from '../update-installer-file'
import { signedFeed, TEST_FEED_PAIR, writtenFeed } from '../update-feed-keys.test-support'

vi.mock('electron', () => ({ app: { getVersion: () => '0.2.1', isPackaged: false, on: vi.fn(), off: vi.fn() }, autoUpdater: {}, BrowserWindow: {}, dialog: {}, net: {}, shell: {} }))

const { AutoUpdater } = await import('./auto-update')
const { UpdateInstaller } = await import('./app-update')
const { WindowsUpdateInstaller, launchInstallerAtQuit } = await import('./windows-update')
const { feedSignatureCheck } = await import('./update-signature')

const BYTES = Buffer.from('the installer of 0.2.2')
const SUM = createHash('sha256').update(BYTES).digest('hex')
const ARCHIVE = 'https://lucium.app/updates/win32-x64/Lucium-Setup-0.2.2.exe'
const offer: UpdateOffer = { version: '0.2.2', url: 'https://lucium.app/telecharger/', notes: '', archive: ARCHIVE, size: BYTES.length, sha256: SUM, kind: 'nsis' }

let temp: string
let folder: string
let file: string
beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'lucium-without-click-'))
  folder = join(temp, 'lucium-update')
  mkdirSync(folder)
  file = join(folder, 'Lucium-Setup.exe')
  writeFileSync(file, BYTES)
})
afterEach(() => rmSync(temp, { recursive: true, force: true }))

describe('autoInstallOn', () => {
  const settings = (over: Partial<Settings>): Settings => ({ ...defaultSettings(), ...over })

  it('is off for a new profile, and needs both the look of the system and its own switch', () => {
    expect(defaultSettings().autoInstallUpdates).toBe(false)
    expect(autoInstallOn(settings({}), 'darwin')).toBe(false)
    expect(autoInstallOn(settings({ autoInstallUpdates: true }), 'darwin')).toBe(true)
    expect(autoInstallOn(settings({ autoInstallUpdates: true, autoUpdate: false }), 'darwin')).toBe(false)
    expect(autoInstallOn(settings({ autoInstallUpdates: true }), 'win32')).toBe(false)
    expect(autoInstallOn(settings({ autoInstallUpdates: true, windowsAutoUpdate: true }), 'win32')).toBe(true)
  })
})

describe('the download the background look starts', () => {
  const FEED = 'https://lucium.app/updates/darwin-arm64/feed.json'
  const release = { currentRelease: '0.2.2', releases: [{ version: '0.2.2', updateTo: { url: 'https://lucium.app/updates/darwin-arm64/Lucium-0.2.2.zip', notes: '' } }] }
  const look = (over: Partial<Settings>, text?: string) => {
    const download = vi.fn(async (_offer: UpdateOffer) => {})
    const notify = vi.fn(() => true)
    const settings: Settings = { ...defaultSettings(), autoUpdate: true, ...over }
    const updater = new AutoUpdater({
      settings: () => settings,
      version: '0.2.1',
      target: { platform: 'darwin', arch: 'arm64' },
      platform: 'darwin',
      feed: () => FEED,
      // The real reading of a feed, signature included.
      fetchFeed: async (url) => feedAnswer(url, new Response(text ?? signedFeed(writtenFeed(release))), feedSignatureCheck(url, [TEST_FEED_PAIR.publicKey], () => {})),
      notify,
      remember: () => {},
      download
    })
    return { updater, download, notify }
  }

  it('downloads the version a signed feed offers, only while the switch is on', async () => {
    const off = look({})
    expect((await off.updater.check())?.kind).toBe('available')
    expect(off.download).not.toHaveBeenCalled()
    expect(off.notify).toHaveBeenCalled()
    const on = look({ autoInstallUpdates: true })
    await on.updater.check()
    expect(on.download).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ version: '0.2.2' }))
  })

  it('downloads nothing from a feed that is not signed, or was changed after its signature', async () => {
    for (const text of [writtenFeed(release), signedFeed(writtenFeed(release)).replace('Lucium-0.2.2.zip', 'Lucium-9.zip')]) {
      const run = look({ autoInstallUpdates: true }, text)
      expect((await run.updater.check())?.kind).toBe('failed')
      expect(run.download).not.toHaveBeenCalled()
    }
  })

  it('shows nothing when the function was switched off while it downloaded', async () => {
    const run = look({ autoInstallUpdates: true })
    run.download.mockImplementation(async () => run.updater.stop())
    await run.updater.check()
    expect(run.notify).not.toHaveBeenCalled()
  })
})

describe('Windows and AppImage: the installer that waits, as Lucium ends', () => {
  function setup(wanted: () => boolean = () => true) {
    const launch = vi.fn()
    const discardNow = vi.fn()
    const log = vi.fn()
    const beforeInstall = vi.fn(async () => {})
    const installer = new WindowsUpdateInstaller({
      feed: () => 'https://lucium.app/updates/win32-x64/feed.json',
      download: async () => ({ ok: true, file, sha256: SUM }),
      beforeInstall,
      verify: async () => true,
      launch: async () => {},
      discard: async () => {},
      discardNow,
      withdrawn: async () => [],
      prepareQuit: () => {},
      quit: () => {},
      report: () => {},
      log,
      // The real last check, on the real file of the test.
      atQuit: { enabled: wanted, verify: (staged, claimed) => verifyInstallerFileNow(folder, staged, claimed), launch }
    })
    return { installer, launch, discardNow, log, beforeInstall }
  }
  const atQuit = async (run: ReturnType<typeof setup>) => {
    await run.installer.download('0.2.2', offer)
    await run.installer.prepareInstall()
    run.installer.leave()
  }

  it('copies the profile, then runs the checked installer, and keeps its file', async () => {
    const run = setup()
    expect(run.installer.installsAtQuit).toBe(true)
    await atQuit(run)
    expect(run.beforeInstall).toHaveBeenCalledOnce()
    expect(run.launch).toHaveBeenCalledExactlyOnceWith(file)
    expect(run.discardNow).not.toHaveBeenCalled()
  })

  it('runs nothing with the switch off', async () => {
    const run = setup(() => false)
    expect(run.installer.installsAtQuit).toBe(false)
    await atQuit(run)
    expect(run.beforeInstall).not.toHaveBeenCalled()
    expect(run.launch).not.toHaveBeenCalled()
    expect(run.discardNow).toHaveBeenCalledOnce()
  })

  it('takes back an installer downloaded by itself, and keeps one a click asked for', async () => {
    const run = setup()
    await run.installer.download('0.2.2', offer, true)
    await run.installer.dropUnasked()
    expect(run.installer.isReady()).toBe(false)
    run.installer.leave()
    expect(run.launch).not.toHaveBeenCalled()

    for (const unasked of [false, true]) {
      const asked = setup()
      await asked.installer.download('0.2.2', offer, unasked)
      // The click that follows takes over, as « À la prochaine fermeture » does.
      await asked.installer.download('0.2.2', offer)
      await asked.installer.dropUnasked()
      expect(asked.installer.isReady()).toBe(true)
    }
  })

  it('runs nothing when the quit was not prepared (a quit the system asks for)', async () => {
    const run = setup()
    await run.installer.download('0.2.2', offer)
    run.installer.leave()
    expect(run.launch).not.toHaveBeenCalled()
    expect(run.discardNow).toHaveBeenCalledOnce()
  })

  it.each([
    ['another content of the same size', () => writeFileSync(file, Buffer.alloc(BYTES.length, 1))],
    ['another size', () => writeFileSync(file, 'short')],
    ['no file', () => rmSync(file)]
  ])('runs nothing when the file failed its last check: %s', async (_name, spoil) => {
    const run = setup()
    await run.installer.download('0.2.2', offer)
    await run.installer.prepareInstall()
    spoil()
    run.installer.leave()
    expect(run.launch).not.toHaveBeenCalled()
    expect(run.discardNow).toHaveBeenCalledOnce()
    expect(run.log).toHaveBeenCalledWith(expect.stringContaining('nothing is installed'))
  })

  it('refuses a link in the place of the installer', () => {
    const elsewhere = join(temp, 'elsewhere.exe')
    writeFileSync(elsewhere, BYTES)
    rmSync(file)
    try {
      symlinkSync(elsewhere, file)
    } catch (error) {
      // Windows without the right to make links: there is nothing to try.
      if ((error as NodeJS.ErrnoException).code === 'EPERM') return
      throw error
    }
    expect(verifyInstallerFileNow(folder, file, offer)).toBe(false)
  })

  it('takes the file away and says why when the installer cannot be started', async () => {
    const run = setup()
    run.launch.mockImplementation(() => {
      throw new Error('access denied')
    })
    await atQuit(run)
    expect(run.discardNow).toHaveBeenCalledOnce()
    expect(run.log).toHaveBeenCalledWith(expect.stringContaining('access denied'))
  })

  it('runs the NSIS installer silently and does not start Lucium again', () => {
    const child = Object.assign(new EventEmitter(), { unref: vi.fn() })
    const start = vi.fn(() => child)
    const log = vi.fn()
    launchInstallerAtQuit(file, start as never, log)
    expect(start).toHaveBeenCalledWith(file, ['/S', '--updated'], { detached: true, stdio: 'ignore', windowsHide: true, shell: false })
    expect(child.unref).toHaveBeenCalled()
    child.emit('error', new Error('blocked'))
    expect(log).toHaveBeenCalledWith(expect.stringContaining('blocked'))
    expect(existsSync(file) && readdirSync(folder)).toEqual(['Lucium-Setup.exe'])
  })
})

describe('macOS: what Squirrel staged by itself once the switch is off', () => {
  function setup() {
    const updater = Object.assign(new EventEmitter(), { setFeedURL: vi.fn(), checkForUpdates: vi.fn(), quitAndInstall: vi.fn() })
    const discard = vi.fn(async () => {})
    const wanted = { now: true }
    const installer = new UpdateInstaller({ feed: () => 'https://lucium.app/updates/darwin-arm64/feed.json', updater: () => updater, prepareQuit: () => {}, report: () => {}, log: () => {}, discard, unaskedWanted: () => wanted.now })
    const downloaded = () => updater.emit('update-downloaded', {}, '', 'Lucium 0.2.2')
    return { installer, updater, discard, wanted, downloaded }
  }

  it('is dropped at once, and before a quit; while the switch is on it stays', async () => {
    const run = setup()
    void run.installer.download('0.2.2', undefined, true)
    run.downloaded()
    await run.installer.prepareInstall()
    expect(run.discard).not.toHaveBeenCalled()
    run.wanted.now = false
    await run.installer.prepareInstall()
    expect(run.discard).toHaveBeenCalledOnce()
    expect(run.installer.isReady()).toBe(false)
  })

  it('is dropped when the switch went off while it downloaded', () => {
    const run = setup()
    void run.installer.download('0.2.2', undefined, true)
    run.wanted.now = false
    run.downloaded()
    expect(run.discard).toHaveBeenCalledOnce()
    expect(run.installer.isReady()).toBe(false)
  })

  it('keeps an update a click asked for, even one that joins a download already running', async () => {
    for (const first of [false, true]) {
      const run = setup()
      void run.installer.download('0.2.2', undefined, first)
      void run.installer.download('0.2.2')
      run.wanted.now = false
      run.downloaded()
      await run.installer.dropUnasked()
      expect(run.discard).not.toHaveBeenCalled()
      expect(run.installer.isReady()).toBe(true)
    }
  })

  it('does not become droppable when the look asks again for an update the person downloaded', async () => {
    const run = setup()
    void run.installer.download('0.2.2')
    run.downloaded()
    await run.installer.download('0.2.2', undefined, true)
    run.wanted.now = false
    await run.installer.dropUnasked()
    expect(run.discard).not.toHaveBeenCalled()
  })
})
