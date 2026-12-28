// How main() wires the update of Windows (index.ts), read from its text as the other wiring tests do (launch-wiring.test.ts): the system picks the installer, the look
// and the preparation before a quit see only an installer that installs at a quit, and an installer that was downloaded and not run goes when the application ends.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const index = readFileSync(join(__dirname, 'index.ts'), 'utf8')

describe('main(): the installer of the system', () => {
  it('makes the one of Windows on Windows, the AppImage’s on an AppImage (a .deb or another Linux copy installs nothing) and Squirrel’s elsewhere', () => {
    expect(index).toMatch(/process\.platform === 'win32'\s*\?\s*createWindowsUpdateInstaller\(installFeed, prepareQuit, sendsGpc, \(\) => withdrawnInFeed\(installFeed\(\)\), prepareForUpdate, installsWithoutClick\)\s*:\s*process\.platform === 'linux'\s*\?\s*linuxInstall\.packaging === 'appimage'\s*\?\s*createAppImageUpdateInstaller\(linuxInstall\.file, installFeed, prepareQuit, sendsGpc, \(\) => withdrawnInFeed\(installFeed\(\)\), prepareForUpdate, installsWithoutClick\)\s*:\s*null\s*:\s*createUpdateInstaller\(installFeed, prepareQuit, sendsGpc, prepareForUpdate, installsWithoutClick\)/)
  })

  it('reads the switch « with no click » at each use, takes back what Squirrel staged when it goes off, and reads the switch of the system before a quit', () => {
    expect(index).toMatch(/const installsWithoutClick = \(\): boolean => autoInstallOn\(store\.get\(\)\.settings, process\.platform\)/)
    expect(index).toMatch(/if \(installedWithoutClick && !now\) void updateInstaller\(\)\?\.dropUnasked\?\.\(\)/)
    expect(index).toMatch(/allowed: \(\) => autoUpdateOn\(store\.get\(\)\.settings, process\.platform\),/)
  })

  it('gives each installer the preparation that copies the profile before the icon comes off, from the data folder to the folder beside it', () => {
    expect(index).toMatch(/const prepareForUpdate = createUpdatePreparation\(\{[\s\S]*?copyOn: \(\) => store\.get\(\)\.settings\.profileCopyBeforeUpdate === true,[\s\S]*?copy: copyProfile,[\s\S]*?dataDir: app\.getPath\('userData'\), copiesDir: copiesDirBeside\(app\.getPath\('userData'\), PROFILE_COPIES_DIR\)[\s\S]*?takeIconOff: process\.platform === 'darwin' \? takeAppIconOffForUpdate : async \(\) => \{\}/)
  })

  it('writes the state, the history and the page index, then the cookies and the storage, in what runs before the copy', () => {
    expect(index).toMatch(/flush: \(\) =>\s*flushForCopy\(\{\s*state: \(\) => store\.flush\(\),\s*history: \(\) => history\.flush\(\),\s*pageIndex: \(\) => pageIndex\.flush\(\),\s*cookies: \(\) => electronModule\.session\.defaultSession\.cookies\.flushStore\(\),\s*storage: \(\) => electronModule\.session\.defaultSession\.flushStorageData\(\),/)
  })

  it('puts in the snapshot of a window that the package manager installs the updates', () => {
    expect(readFileSync(join(__dirname, 'shell/browser.ts'), 'utf8')).toContain('...updatesByPackageOfSnapshot(),')
  })

  it('tells a .deb or a .rpm the command and only on those, and takes away the copy an update kept once the new AppImage runs', () => {
    expect(index).toMatch(/setDebAdviser\(process\.platform === 'linux' && \(linuxInstall\.packaging === 'deb' \|\| linuxInstall\.packaging === 'rpm'\) \? createDebAdviser\(linuxInstall\.packaging, sendsGpc\) : null\)/)
    expect(index).toMatch(/if \(linuxInstall\.packaging === 'appimage'\) void removePreviousAppImage\(linuxInstall\.file,/)
  })

  it('gives the look before a quit and the preparation before a quit only the installer that installs at a quit', () => {
    expect(index).toMatch(/installUpdateQuitCheck\(\{\s*app,\s*installer: installerAtQuit,/)
    expect(index).toMatch(/installPrepareBeforeQuit\(\{\s*app,\s*installer: installerAtQuit,/)
  })

  it('removes an installer that was downloaded and not run when the application ends, before the quit flow installs its last write', () => {
    const leave = index.indexOf("app.on('will-quit', () => updateInstaller()?.leave())")
    expect(leave).toBeGreaterThan(-1)
    expect(leave).toBeLessThan(index.indexOf('installQuitFlow({'))
  })
})
