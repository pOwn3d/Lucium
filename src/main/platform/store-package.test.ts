// The package of the Microsoft Store (card 2054). Nothing is built: the manifest is written by the function of the installed electron-builder (the
// lockfile's) from electron-builder.yml, on any system, and read as text.

import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tempDir } from '../temp-dir'

type Config = Record<string, any>

const ROOT = join(__dirname, '..', '..', '..')
const fromBuilder = createRequire(createRequire(join(ROOT, 'package.json')).resolve('electron-builder/package.json'))
const libRoot = join(fromBuilder.resolve('app-builder-lib/package.json'), '..')
const { load } = createRequire(join(libRoot, 'package.json'))('js-yaml') as { load: (text: string) => unknown }
const AppXTarget = fromBuilder(join(libRoot, 'out', 'targets', 'AppxTarget.js')).default as { prototype: object }
const config = load(readFileSync(join(ROOT, 'electron-builder.yml'), 'utf8')) as Config

async function manifest(arch: number): Promise<string> {
  const target = Object.create(AppXTarget.prototype) as { options: Config; packager: unknown; writeManifest: (file: string, arch: number, publisher: string, assets: string[]) => Promise<void> }
  target.options = { ...config.win, ...config.appx }
  target.packager = {
    config,
    platformSpecificBuildOptions: config.win,
    appInfo: { productName: config.productName, productFilename: config.productName, name: 'lucium', companyName: 'Lucium contributors', description: 'Lucium', getVersionInWeirdWindowsForm: () => '1.2.3.0' },
    info: { metadata: {}, appDir: ROOT },
    getResource: async () => null
  }
  const file = join(tempDir('lucium-appx-'), 'AppxManifest.xml')
  await target.writeManifest(file, arch, 'CN=ms', readdirSync(join(ROOT, 'build', 'appx')))
  return readFileSync(file, 'utf8')
}

const all = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((match) => match[1]!)
const X64 = 1
const ARM64 = 3

describe('the manifest of the package of the Store', () => {
  it('declares runFullTrust and no other capability', async () => {
    const xml = await manifest(X64)
    expect(all(xml, /<(?:rescap:|uap:)?(?:Device)?Capability Name="([^"]+)"/g)).toEqual(['runFullTrust'])
  })

  it('declares the web addresses and the commands of Lucium, and the same files as the installer', async () => {
    const xml = await manifest(X64)
    expect(all(xml, /<uap:Protocol Name="([^"]+)"/g)).toEqual(['http', 'https', 'lucium'])
    const installer = readFileSync(join(ROOT, 'build', 'installer.nsh'), 'utf8')
    const installed = all(installer, /Capabilities\\FileAssociations" "(\.[a-z-]+)"/g).sort()
    expect(installed.length).toBeGreaterThan(5)
    expect(all(xml, /<uap:FileType>([^<]+)</g).sort()).toEqual(installed)
  })

  it('names the application and its languages, for both processors', async () => {
    for (const [arch, word] of [[X64, 'x64'], [ARM64, 'arm64']] as const) {
      const xml = await manifest(arch)
      expect(xml).toContain(`ProcessorArchitecture="${word}"`)
      expect(xml).toContain('<Application Id="Lucium" Executable="app\\Lucium.exe"')
      expect(xml).toContain('<PublisherDisplayName>ConsilioWEB</PublisherDisplayName>')
      expect(xml).toContain('MinVersion="10.0.17763.0"')
      expect(all(xml, /<Resource Language="([^"]+)"/g)).toEqual(['en-US', 'fr-FR', 'es-ES'])
    }
  })

  it('has its own tiles, of the sizes the manifest names, and none of the samples of electron-builder', () => {
    const size = (name: string): number[] => {
      const png = readFileSync(join(ROOT, 'build', 'appx', name))
      return [png.readUInt32BE(16), png.readUInt32BE(20)]
    }
    expect(size('StoreLogo.png')).toEqual([50, 50])
    expect(size('Square44x44Logo.png')).toEqual([44, 44])
    expect(size('Square150x150Logo.png')).toEqual([150, 150])
    expect(size('Wide310x150Logo.png')).toEqual([310, 150])
  })

  it('is built apart from the installer of the site, and publishes nothing', () => {
    expect(config.win.target.map((entry: { target: string }) => entry.target)).toEqual(['nsis'])
    expect(config.appx.artifactName).toBe('Lucium-Store-${version}-${arch}.${ext}')
    for (const section of [config, config.win, config.appx]) expect(section).not.toHaveProperty('publish')
  })
})
