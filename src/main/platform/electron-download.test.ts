import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

// The Electron of the installers is not the one of node_modules: electron-builder downloads its own zip to package. Without `electronDownload.checksums`
// (electron-builder.yml) it compares that zip with the SHASUMS256.txt of the same release only, so a release changed on GitHub's side would be packaged.
const root = fileURLToPath(new URL('../../../', import.meta.url))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { devDependencies: { electron: string } }
const version = pkg.devDependencies.electron

// electron-builder's own modules, reached through it: none of them is a dependency of the project.
const fromRoot = createRequire(join(root, 'package.json'))
const fromBuilder = createRequire(realpathSync(fromRoot.resolve('electron-builder/package.json')))
const lib = dirname(fromBuilder.resolve('app-builder-lib/package.json'))
const fromLib = createRequire(join(lib, 'package.json'))

interface BuilderConfig {
  electronDownload?: { checksums?: Record<string, string> }
}
const config = (fromLib('js-yaml') as { load: (text: string) => BuilderConfig }).load(readFileSync(join(root, 'electron-builder.yml'), 'utf8'))
const recorded = config.electronDownload?.checksums ?? {}

const { downloadElectronArtifactZip } = fromLib(join(lib, 'out/util/electronGet.js')) as {
  downloadElectronArtifactZip: (options: Record<string, unknown>) => Promise<string>
}

// The processors electron-builder.yml and the workflows package for.
const TARGETS = ['darwin-arm64', 'darwin-x64', 'linux-arm64', 'linux-x64', 'win32-arm64', 'win32-x64']
const zipName = (target: string) => `electron-v${version}-${target}.zip`

const work = mkdtempSync(join(tmpdir(), 'lucium-electron-download-'))
afterAll(() => rmSync(work, { recursive: true, force: true }))

/** What electron-builder does to fetch Electron, with a downloader that writes `content` instead of going to the network. */
function fetchElectron(target: string, content: string, electronDownload: object = config.electronDownload ?? {}) {
  const [platform, arch] = target.split('-')
  const downloader = { download: async (_url: string, path: string) => writeFileSync(path, content) }
  return downloadElectronArtifactZip({
    electronDownload: { platform, arch, version, ...electronDownload, downloader },
    artifactName: 'electron',
    platformName: platform,
    arch,
    version,
    cacheDir: mkdtempSync(join(work, 'cache-')),
  })
}

describe('the Electron that electron-builder packages', () => {
  it('has a recorded sum for every processor, equal to the one of the electron package the lockfile pins', () => {
    // After a change of Electron: copy these lines of node_modules/electron/checksums.json into electron-builder.yml.
    const locked = JSON.parse(readFileSync(join(dirname(fromRoot.resolve('electron/package.json')), 'checksums.json'), 'utf8')) as Record<string, string>
    expect(recorded).toEqual(Object.fromEntries(TARGETS.map((target) => [zipName(target), locked[zipName(target)]])))
  })

  // Any other key can drop the sums on the way: with `mirrorOptions`, electron-builder's createDownloadOpts (ElectronFramework.js) passes the mirror on
  // alone, while downloadElectronArtifactZip, used below, still sees them.
  it('configures the sums and nothing else', () => {
    expect(Object.keys(config.electronDownload ?? {})).toEqual(['checksums'])
  })

  it('refuses an archive that is not the recorded one', async () => {
    for (const target of TARGETS) await expect(fetchElectron(target, 'altered archive'), target).rejects.toThrow(/did not match expected checksum/)
  })

  it('refuses an archive no sum is recorded for', async () => {
    await expect(fetchElectron('linux-ia32', 'some archive')).rejects.toThrow(/No checksum/)
  })

  it('accepts the archive the sum was taken from (the refusals above are about the content)', async () => {
    const content = 'the archive'
    const checksums = { [zipName('linux-x64')]: createHash('sha256').update(content).digest('hex') }
    const path = await fetchElectron('linux-x64', content, { checksums })
    expect(readFileSync(path, 'utf8')).toBe(content)
  })

  it('is a configuration electron-builder accepts', async () => {
    const { validateConfiguration } = fromLib(join(lib, 'out/util/config/config.js')) as {
      validateConfiguration: (value: unknown, logger: { isEnabled: boolean; add: () => void }) => Promise<void>
    }
    await expect(validateConfiguration(config, { isEnabled: false, add: () => {} })).resolves.toBeUndefined()
  })
})
