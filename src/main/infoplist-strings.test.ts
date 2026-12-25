import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { tempDir } from './temp-dir'

const require = createRequire(import.meta.url)
const { INFOPLIST_LANGUAGES, putInfoPlistStrings } = require('../../scripts/infoplist-strings.cjs') as { INFOPLIST_LANGUAGES: string[]; putInfoPlistStrings(resources: string, source?: string): void }
// The fake packages here carry no translation files (some 79 MB): their check has its own test (scripts/notices/shipped-notices.test.ts).
const translationFiles = require('../../scripts/translation-models.cjs') as { bundledProblems(dir: string): string[] }
const checkTranslation = translationFiles.bundledProblems
beforeAll(() => void (translationFiles.bundledProblems = () => []))
afterAll(() => void (translationFiles.bundledProblems = checkTranslation))
const afterPack = (require('../../scripts/after-pack.cjs') as { default(context: unknown): Promise<void> }).default
const notices = require('../../scripts/notices/shipped-notices.cjs') as { PROJECT_NOTICES: { shipped: string; minBytes: number }[] }
const read = (relative: string): string => readFileSync(fileURLToPath(new URL(`../../${relative}`, import.meta.url)), 'utf8')
const builder = createRequire(require.resolve('app-builder-lib/package.json', { paths: [dirname(require.resolve('electron-builder/package.json'))] }))
const { mac } = (builder('js-yaml') as { load(text: string): { mac: { extendInfo: { CFBundleLocalizations: string[]; NSLocalNetworkUsageDescription: string } } } }).load(read('electron-builder.yml'))

const sentence = (strings: string, key: string): string => new RegExp(`^"${key}" = "([^"\\\\]+)";$`, 'm').exec(strings)?.[1] ?? ''

// Every permission of the system a page can lead Lucium to ask for. Without the key macOS never asks (position, local network), or asks with the English
// sentence of Electron (camera, microphone).
const KEYS = ['NSLocalNetworkUsageDescription', 'NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSLocationUsageDescription', 'NSLocationWhenInUseUsageDescription']

describe.each(KEYS)('the sentence of macOS for %s', (key) => {
  it('is written in French, English and Spanish, each its own, the French one as in Info.plist', () => {
    const [fr, en, es] = ['fr', 'en', 'es'].map((language) => sentence(read(`build/infoplist/${language}.strings`), key))
    expect(fr).toBe((mac.extendInfo as unknown as Record<string, string>)[key])
    expect(en).not.toBe('')
    expect(es).not.toBe('')
    expect(new Set([fr, en, es]).size).toBe(3)
  })
})

describe('the sentences of Info.plist, per language', () => {
  it('has its languages declared in CFBundleLocalizations', () => {
    expect(mac.extendInfo.CFBundleLocalizations).toEqual(INFOPLIST_LANGUAGES)
    expect(INFOPLIST_LANGUAGES).toEqual(['fr', 'en', 'es'])
  })

  it('is put in the bundle by after-pack.cjs, in the folder of each language', async () => {
    const dist = tempDir('lucium-infoplist-engine-')
    for (const [name, size] of [['LICENSE', 1096], ['LICENSES.chromium.html', 1_200_000]] as const) writeFileSync(join(dist, name), 'x'.repeat(size))
    const appOutDir = tempDir('lucium-infoplist-app-')
    const resources = join(appOutDir, 'Lucium.app', 'Contents', 'Resources')
    const koffi = join(resources, 'app.asar.unpacked', 'node_modules', '@koromix', 'koffi-darwin-arm64', 'darwin_arm64')
    mkdirSync(koffi, { recursive: true })
    writeFileSync(join(koffi, 'koffi.node'), 'x')
    for (const { shipped, minBytes } of notices.PROJECT_NOTICES) writeFileSync(join(resources, shipped), 'x'.repeat(minBytes))
    await afterPack({ appOutDir, arch: 3, electronPlatformName: 'darwin', packager: { appInfo: { productFilename: 'Lucium' }, projectDir: appOutDir, config: { electronDist: dist } } })
    for (const language of ['fr', 'en', 'es']) expect(readFileSync(join(resources, `${language}.lproj`, 'InfoPlist.strings'), 'utf8')).toBe(read(`build/infoplist/${language}.strings`))
  })

  it('stops the build when a source is missing, and writes nothing', () => {
    const source = tempDir('lucium-infoplist-source-')
    const resources = tempDir('lucium-infoplist-resources-')
    for (const language of ['fr', 'en']) writeFileSync(join(source, `${language}.strings`), 'x')
    expect(() => putInfoPlistStrings(resources, source)).toThrow(/es\.strings/)
    expect(existsSync(join(resources, 'fr.lproj'))).toBe(false)
  })
})
