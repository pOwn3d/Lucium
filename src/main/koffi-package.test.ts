import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { tempDir } from './temp-dir'

const require = createRequire(import.meta.url)
const { koffiPackageProblems } = require('../../scripts/koffi-package.cjs') as { koffiPackageProblems(resources: string, arch: string, platform?: string): string[] }
// The fake packages here carry no translation files (some 79 MB): their check has its own test (scripts/notices/shipped-notices.test.ts).
const translationFiles = require('../../scripts/translation-models.cjs') as { bundledProblems(dir: string): string[] }
const checkTranslation = translationFiles.bundledProblems
beforeAll(() => void (translationFiles.bundledProblems = () => []))
afterAll(() => void (translationFiles.bundledProblems = checkTranslation))
const afterPack = (require('../../scripts/after-pack.cjs') as { default(context: unknown): Promise<void> }).default
const notices = require('../../scripts/notices/shipped-notices.cjs') as { PROJECT_NOTICES: { shipped: string; minBytes: number }[] }

// electron-builder's own file filter and configuration reader, as installed: what it copies of a module is asked of it, without any build.
const builder = createRequire(require.resolve('app-builder-lib/package.json', { paths: [dirname(require.resolve('electron-builder/package.json'))] }))
type Matcher = { createFilter(): (file: string, stat: unknown) => boolean }
const { getNodeModuleFileMatcher } = builder('./out/fileMatcher') as { getNodeModuleFileMatcher(appDir: string, destination: string, expand: (pattern: string) => string, platform: unknown, packager: unknown): Matcher }
type Config = { files: unknown; mac?: unknown; win?: unknown }
const { doMergeConfigs } = builder('./out/util/config/config') as { doMergeConfigs(configs: unknown[]): Config }
// Merged as electron-builder merges it before a build: `files` then has the shape the build reads.
const config = doMergeConfigs([(builder('js-yaml') as { load(text: string): unknown }).load(readFileSync(fileURLToPath(new URL('../../electron-builder.yml', import.meta.url)), 'utf8'))])

const put = (...path: string[]): string => {
  const file = join(...path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, 'x')
  return file
}

/** The processors whose koffi binary a Mac or Windows build for `arch` copies, when both are installed. */
function copied(arch: string, platform: 'darwin' | 'win32' = 'darwin'): string[] {
  const app = tempDir('lucium-koffi-app-')
  const out = tempDir('lucium-koffi-out-')
  const matcher = getNodeModuleFileMatcher(app, out, (pattern) => pattern.replaceAll('${arch}', arch), (platform === 'darwin' ? config.mac : config.win) ?? {}, { config, debugLogger: { isEnabled: false } })
  const filter = matcher.createFilter()
  return ['arm64', 'x64'].filter((processor) => {
    const relative = `node_modules/@koromix/koffi-${platform}-${processor}/${platform}_${processor}/koffi.node`
    const file = put(app, ...relative.split('/'))
    return filter(file, Object.assign(lstatSync(file), { moduleFullFilePath: relative }))
  })
}

describe('koffi in a Mac package', () => {
  it('is copied for the processor of the build only, when both binaries are installed (electron-builder.yml)', () => {
    expect(copied('x64')).toEqual(['x64'])
    expect(copied('arm64')).toEqual(['arm64'])
  })

  /** The resources of a package that holds these koffi binaries, with what electron-builder.yml copies beside them. */
  function packaged(...processors: string[]): { appOutDir: string; resources: string } {
    const appOutDir = tempDir('lucium-koffi-package-')
    const resources = join(appOutDir, 'Lucium.app', 'Contents', 'Resources')
    for (const { shipped, minBytes } of notices.PROJECT_NOTICES) {
      put(resources, shipped)
      writeFileSync(join(resources, shipped), 'x'.repeat(minBytes))
    }
    for (const processor of processors) put(resources, 'app.asar.unpacked', 'node_modules', '@koromix', `koffi-darwin-${processor}`, `darwin_${processor}`, 'koffi.node')
    return { appOutDir, resources }
  }

  it('is refused when the binary of the processor is missing, or the other one came along', () => {
    expect(koffiPackageProblems(packaged('x64').resources, 'x64')).toEqual([])
    expect(koffiPackageProblems(packaged('arm64').resources, 'arm64')).toEqual([])
    expect(koffiPackageProblems(packaged('arm64').resources, 'x64')).toEqual([expect.stringContaining('koffi-darwin-x64 is not in the package'), expect.stringContaining('koffi-darwin-arm64 is in the x64 package')])
    expect(koffiPackageProblems(packaged().resources, 'x64')).toEqual([expect.stringContaining('--cpu=arm64,x64')])
    expect(koffiPackageProblems(packaged('arm64', 'x64').resources, 'arm64')).toEqual([expect.stringContaining('koffi-darwin-x64 is in the arm64 package')])
  })

  it('stops the build: after-pack.cjs, with electron-builder’s number of the processor (1 is x64, 3 is arm64)', async () => {
    const dist = tempDir('lucium-koffi-engine-')
    for (const [name, size] of [['LICENSE', 1096], ['LICENSES.chromium.html', 1_200_000]] as const) writeFileSync(join(dist, name), 'x'.repeat(size))
    const run = (processors: string[], arch: number): Promise<void> => {
      const { appOutDir } = packaged(...processors)
      return afterPack({ appOutDir, arch, electronPlatformName: 'darwin', packager: { appInfo: { productFilename: 'Lucium' }, projectDir: appOutDir, config: { electronDist: dist } } })
    }
    await expect(run([], 1)).rejects.toThrow(/koffi-darwin-x64 is not in the package/)
    await expect(run(['arm64', 'x64'], 1)).rejects.toThrow(/koffi-darwin-arm64 is in the x64 package/)
    await expect(run([], 3)).rejects.toThrow(/koffi-darwin-arm64 is not in the package/)
    await expect(run(['x64'], 1)).resolves.toBeUndefined()
    await expect(run(['arm64'], 3)).resolves.toBeUndefined()
  })
})

describe('koffi in a Windows package', () => {
  it('is copied for the processor of the build only, when both binaries are installed (electron-builder.yml)', () => {
    expect(copied('x64', 'win32')).toEqual(['x64'])
    expect(copied('arm64', 'win32')).toEqual(['arm64'])
  })

  /** A Windows package (resources/ beside the executable) that holds these koffi binaries, with the notices it must carry. */
  function packaged(...processors: string[]): { appOutDir: string; resources: string } {
    const appOutDir = tempDir('lucium-koffi-win-')
    const resources = join(appOutDir, 'resources')
    for (const { shipped, minBytes } of notices.PROJECT_NOTICES) {
      put(resources, shipped)
      writeFileSync(join(resources, shipped), 'x'.repeat(minBytes))
    }
    for (const processor of processors) put(resources, 'app.asar.unpacked', 'node_modules', '@koromix', `koffi-win32-${processor}`, `win32_${processor}`, 'koffi.node')
    return { appOutDir, resources }
  }

  it('is refused when the ARM64 binary is missing from an ARM64 package, or the other one came along', () => {
    expect(koffiPackageProblems(packaged('arm64').resources, 'arm64', 'win32')).toEqual([])
    expect(koffiPackageProblems(packaged('x64').resources, 'x64', 'win32')).toEqual([])
    expect(koffiPackageProblems(packaged('x64').resources, 'arm64', 'win32')).toEqual([expect.stringContaining('koffi-win32-arm64 is not in the package'), expect.stringContaining('koffi-win32-x64 is in the arm64 package (files of electron-builder.yml')])
    expect(koffiPackageProblems(packaged().resources, 'arm64', 'win32')).toEqual([expect.stringContaining('--cpu=arm64,x64')])
    expect(koffiPackageProblems(packaged('arm64', 'x64').resources, 'x64', 'win32')).toEqual([expect.stringContaining('koffi-win32-arm64 is in the x64 package')])
  })

  it('stops the build: after-pack.cjs, on a Windows package', async () => {
    const dist = tempDir('lucium-koffi-engine-')
    for (const [name, size] of [['LICENSE', 1096], ['LICENSES.chromium.html', 1_200_000]] as const) writeFileSync(join(dist, name), 'x'.repeat(size))
    const run = (processors: string[], arch: number): Promise<void> => {
      const { appOutDir } = packaged(...processors)
      return afterPack({ appOutDir, arch, electronPlatformName: 'win32', packager: { appInfo: { productFilename: 'Lucium' }, projectDir: appOutDir, config: { electronDist: dist } } })
    }
    await expect(run(['x64'], 3)).rejects.toThrow(/koffi-win32-arm64 is not in the package/)
    await expect(run(['arm64', 'x64'], 3)).rejects.toThrow(/koffi-win32-x64 is in the arm64 package/)
    await expect(run(['arm64'], 3)).resolves.toBeUndefined()
    await expect(run(['x64'], 1)).resolves.toBeUndefined()
  })
})
