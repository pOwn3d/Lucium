// What each package carries of resources/backgrounds: macOS, Windows and Linux carry all of them (card 1947), under the same list. electron-builder.yml is read and copied by the functions of the installed electron-builder (the lockfile's), so that
// what is tested is how it combines the list of a platform with the global one, not how we believe it does. Nothing is packaged: a small project of empty
// files is copied into a temporary folder. The names are not a list of today's videos: any `lucium-*` file of the folder is concerned.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { shipsBuiltinBackgrounds } from '@shared/builtin-backgrounds'
import { tempDir } from '../temp-dir'

type Config = Record<string, unknown>
interface Matcher {
  from: string
}
interface FileMatchers {
  getFileMatchers: (config: Config, name: string, destination: string, options: { defaultSrc: string; globalOutDir: string; macroExpander: (it: string) => string; customBuildOptions: Config }) => Matcher[] | null
  copyFiles: (matchers: Matcher[], transformer: null) => Promise<unknown>
}

const ROOT = join(__dirname, '..', '..', '..')
const fromBuilder = createRequire(createRequire(join(ROOT, 'package.json')).resolve('electron-builder/package.json'))
const fromLib = createRequire(fromBuilder.resolve('app-builder-lib/package.json'))
const { getFileMatchers, copyFiles } = fromBuilder(join(fromBuilder.resolve('app-builder-lib/package.json'), '..', 'out', 'fileMatcher.js')) as FileMatchers
const { load } = fromLib('js-yaml') as { load: (text: string) => unknown }
const config = load(readFileSync(join(ROOT, 'electron-builder.yml'), 'utf8')) as Config

/** The files of the real folder that are the videos and their pictures, and one that does not exist yet. */
const VIDEOS = [...readdirSync(join(ROOT, 'resources', 'backgrounds')).filter((name) => name.startsWith('lucium-')), 'lucium-a-later-one.mp4', 'lucium-a-later-one.jpg'].sort()

/** The `lucium-*` files that the extra resources and extra files of a platform put anywhere in its package. */
async function carried(platform: 'mac' | 'win' | 'linux'): Promise<string[]> {
  const project = tempDir('lucium-packaging-')
  mkdirSync(join(project, 'resources', 'backgrounds'), { recursive: true })
  for (const name of VIDEOS) writeFileSync(join(project, 'resources', 'backgrounds', name), name)
  const out = join(project, 'out-package')
  for (const kind of ['extraResources', 'extraFiles']) {
    const matchers = getFileMatchers(config, kind, join(out, kind), { defaultSrc: project, globalOutDir: out, macroExpander: (it) => it, customBuildOptions: (config[platform] ?? {}) as Config }) ?? []
    // Only the sources the small project has: the others (documents, fonts, helpers) are not what is looked at here.
    await copyFiles(matchers.filter((matcher) => existsSync(matcher.from)), null)
  }
  if (!existsSync(out)) return []
  return (readdirSync(out, { recursive: true }) as string[]).map((path) => path.split(/[\\/]/).pop()!).filter((name) => name.startsWith('lucium-')).sort()
}

describe('the videos of the background of a space, in the packages', () => {
  it('has videos to speak of', () => {
    expect(VIDEOS.filter((name) => name.endsWith('.mp4')).length).toBeGreaterThan(1)
  })

  it('are all in the macOS, Windows and Linux packages', async () => {
    for (const platform of ['mac', 'win', 'linux'] as const) expect(await carried(platform), platform).toEqual(VIDEOS)
  })

  it('are listed the same way under mac and win, so that the two cannot drift apart', () => {
    const list = (platform: 'mac' | 'win' | 'linux'): unknown => ((config[platform] as { extraResources?: unknown[] }).extraResources ?? []).filter((entry) => (entry as { from?: string }).from === 'resources/backgrounds')
    expect(list('mac')).toHaveLength(1)
    expect(list('win')).toEqual(list('mac'))
    expect(list('linux')).toEqual(list('mac'))
  })

  it('are offered by the application exactly where they are packaged', async () => {
    for (const [platform, key] of [['darwin', 'mac'], ['win32', 'win'], ['linux', 'linux']] as const) expect((await carried(key)).length > 0, platform).toBe(shipsBuiltinBackgrounds(platform))
  })
})
