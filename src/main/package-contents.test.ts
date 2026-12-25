// What app.asar is made of, on every system: the built application and package.json (the production modules are added apart). electron-builder.yml
// is merged and read by the functions of the installed electron-builder (the lockfile's), since what matters is how it combines the global `files`
// with the one of a platform, not how we believe it does. Nothing is packaged: a small project of stand-in files is copied into a temporary folder.
// `pnpm verify:app` reads the same on the real Mac package (isExpectedInPackage, src/main/verify-app.ts).

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { tempDir } from './temp-dir'
import { isExpectedInPackage } from './verify-app'

type Platform = 'mac' | 'win' | 'linux'
type Config = Record<string, unknown>

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const fromBuilder = createRequire(createRequire(join(ROOT, 'package.json')).resolve('electron-builder/package.json'))
const builder = createRequire(fromBuilder.resolve('app-builder-lib/package.json'))
const { doMergeConfigs } = builder('./out/util/config/config') as { doMergeConfigs(configs: unknown[]): Config }
type Matcher = { to: string }
const { getMainFileMatchers, getNodeModuleFileMatcher, copyFiles } = builder('./out/fileMatcher') as {
  getNodeModuleFileMatcher(appDir: string, destination: string, expand: (pattern: string) => string, platformOptions: Config, packager: unknown): Matcher
  getMainFileMatchers(appDir: string, destination: string, expand: (pattern: string) => string, platformOptions: Config, packager: unknown, outDir: string, isElectronCompile: boolean): Matcher[]
  copyFiles(matchers: Matcher[], transformer: null): Promise<unknown>
}
// What walks each production package when app.asar is made (app-builder-lib, util/appFileCopier.js).
const { NodeModuleCopyHelper } = builder('./out/util/NodeModuleCopyHelper') as {
  NodeModuleCopyHelper: new (matcher: Matcher, packager: unknown) => { collectNodeModules(module: { name: string; dir: string }, excludedExts: string[], destination: string): Promise<string[]> }
}
const { load } = builder('js-yaml') as { load(text: string): Config }
const YAML = readFileSync(join(ROOT, 'electron-builder.yml'), 'utf8')

const BUILT = ['out/main/index.js', 'out/preload/index.js', 'out/renderer/index.html', 'package.json']
/** What a working tree of the repository holds beside the application, and the built tests, which no package carries. */
const LEFT = [
  'AGENTS.md',
  'CHANGELOG.md',
  'docs/architecture.md',
  'ios/project.yml',
  'native/vault-xpc/build.sh',
  'out-native/vault-xpc.node',
  'native/spotlight/build.sh',
  'out-native/spotlight.node',
  'out/main/smoke-run-C0ffee11.js',
  'out/main/app.test-support-B2BDDH0f.js',
  'scripts/verify-app.mjs',
  'src/main/index.ts',
  'tests/e2e/settings.spec.ts',
  'tsconfig.json'
]

/** The files electron-builder copies from the project into app.asar, node_modules apart, for one system and processor. */
async function carried(platform: Platform, arch: string, yaml = YAML): Promise<string[]> {
  const project = tempDir('lucium-contents-')
  for (const path of [...BUILT, ...LEFT]) {
    mkdirSync(dirname(join(project, path)), { recursive: true })
    writeFileSync(join(project, path), 'x')
  }
  const config = doMergeConfigs([load(yaml)])
  const packager = { info: { projectDir: project, buildResourcesDir: 'build', isPrepackedAppAsar: false, config, debugLogger: { isEnabled: false } } }
  const matchers = getMainFileMatchers(project, tempDir('lucium-contents-out-'), (pattern) => pattern.replaceAll('${arch}', arch), (config[platform] ?? {}) as Config, packager, join(project, 'dist'), false)
  const found = new Set<string>()
  // One folder per set: two sets may hold the same file (the archive takes it once, a copy would refuse the second).
  for (const matcher of matchers) {
    const out = tempDir('lucium-contents-set-')
    matcher.to = out
    await copyFiles([matcher], null)
    for (const path of readdirSync(out, { recursive: true }) as string[]) if (statSync(join(out, path)).isFile()) found.add(path.split(sep).join('/'))
  }
  return [...found].sort()
}

describe('the files of the repository in app.asar', () => {
  it.each([
    ['mac', 'arm64'],
    ['mac', 'x64'],
    ['win', 'x64'],
    ['win', 'arm64'],
    ['linux', 'x64'],
    ['linux', 'arm64']
  ] as const)('are the built application and package.json alone (%s %s)', async (platform, arch) => {
    const found = await carried(platform, arch)
    expect(found).toEqual(BUILT)
    expect(found.filter((path) => !isExpectedInPackage(path))).toEqual([])
  })

  // The trap itself, so that this test is known to see it: should electron-builder stop doing that, the comment of electron-builder.yml is out of date.
  it('would be the whole repository with a list of exclusions alone under a platform', async () => {
    const trapped = YAML.replace(/^mac:\n/m, "mac:\n  files:\n    - '!**/nothing/**'\n")
    expect(trapped).not.toBe(YAML)
    expect(await carried('mac', 'arm64', trapped)).toEqual(expect.arrayContaining(['AGENTS.md', 'src/main/index.ts']))
  })
})

/** The files of the production packages that app.asar takes, out of these (`<package>/<file>`), by the patterns electron-builder keeps for node_modules. */
async function carriedOfPackages(platform: Platform, files: readonly string[]): Promise<string[]> {
  const project = tempDir('lucium-contents-')
  for (const path of files) {
    mkdirSync(dirname(join(project, 'node_modules', path)), { recursive: true })
    writeFileSync(join(project, 'node_modules', path), 'x')
  }
  const config = doMergeConfigs([load(YAML)])
  const packager = { config, debugLogger: { isEnabled: false }, appInfo: {}, getWorkspaceRoot: async () => project }
  const matcher = getNodeModuleFileMatcher(project, tempDir('lucium-contents-out-'), (pattern) => pattern.replaceAll('${arch}', 'arm64'), (config[platform] ?? {}) as Config, packager)
  const copier = new NodeModuleCopyHelper(matcher, packager)
  const found: string[] = []
  for (const name of new Set(files.map((path) => path.split('/')[0]!))) {
    const dir = join(project, 'node_modules', name)
    for (const file of await copier.collectNodeModules({ name, dir }, [], join('node_modules', name))) {
      if (statSync(file).isFile()) found.push(`${name}${file.slice(dir.length).split(sep).join('/')}`)
    }
  }
  return found.sort()
}

describe('the files of the production packages in app.asar', () => {
  const run = ['koffi/LICENSE.txt', 'koffi/index.js', 'tldts/LICENSE', 'tldts/package.json', 'ghostery/dist/cjs/index.js']
  const forAuthors = [
    'tldts/dist/cjs/index.js.map',
    'tldts/src/request.ts',
    'tldts/index.mts',
    'koffi/vendor/node-addon-api/napi.h',
    'koffi/src/koffi/src/call.cc',
    'koffi/src/koffi/src/ffi.cpp',
    'koffi/src/core/base.c'
  ]

  it.each(['mac', 'win', 'linux'] as const)('are what runs and the licences, without source maps or sources (%s)', async (platform) => {
    expect(await carriedOfPackages(platform, [...run, ...forAuthors])).toEqual([...run].sort())
  })
})
