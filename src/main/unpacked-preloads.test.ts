// A preload read from app.asar.unpacked and left out of `asarUnpack` exists only in the packaged application, as a file that is not there:
// Electron registers the path without a word and the script never runs. No run from the sources can see it, so the files are compared as text.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { UNPACKED_PRELOADS } from './verify-app'
import { posix } from './windows.test-support'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const MAIN = join(ROOT, 'src', 'main')

/** The extension library registers its own preload; `readablePreloadPath` (engine/extension-runtime.ts) sends it outside app.asar. */
const LIBRARY_PRELOAD = 'node_modules/electron-chrome-extensions/dist/chrome-extension-api.preload.js'

/** A module of node_modules as the package carries it, whatever store the installation keeps it in. */
function packaged(resolved: string): string {
  const path = posix(resolved)
  return path.slice(path.lastIndexOf('node_modules/'))
}

/** Every file the main process asks for in app.asar.unpacked by rewriting a path; a way of writing it this cannot read fails. */
function readOutside(): string[] {
  const sources = readdirSync(MAIN, { recursive: true, encoding: 'utf8' }).filter(
    // verify-app.ts reads the bundle it checks, from outside the application; unpacked-integrity.ts compares each file of app.asar.unpacked with the hash
    // of the sealed header (the list of files comes from that header, not from a path written in the code, and a test of its own covers it).
    (file) => file.endsWith('.ts') && !/(\.test|test-support)\.ts$|^smoke|^verify-app\.ts$|^unpacked-integrity\.ts$/.test(posix(file))
  )
  return sources.flatMap((source) => {
    const file = join(MAIN, source)
    return readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => line.includes("'app.asar.unpacked'"))
      .map((line) => {
        const own = /join\(\w+, '\.\.\/preload\/([\w-]+\.js)'\)\.replace\('app\.asar', 'app\.asar\.unpacked'\)/.exec(line)?.[1]
        if (own) return `out/preload/${own}`
        const module = /\.resolve\('([^']+)'\)\.replace\('app\.asar', 'app\.asar\.unpacked'\)/.exec(line)?.[1]
        if (module) return packaged(createRequire(file).resolve(module))
        throw new Error(`${posix(source)} reads app.asar.unpacked in a way this test cannot follow: ${line.trim()}`)
      })
  })
}

/** The paths of `asarUnpack` in electron-builder.yml. */
function asarUnpack(): string[] {
  const block = /^asarUnpack:\n((?:[ \t]+.*\n)+)/m.exec(readFileSync(join(ROOT, 'electron-builder.yml'), 'utf8'))?.[1] ?? ''
  return [...block.matchAll(/^ +- (\S+)$/gm)].map((found) => found[1] as string)
}

describe('the preloads read from app.asar.unpacked', () => {
  it('are all in asarUnpack of electron-builder.yml', () => {
    const unpacked = asarUnpack()
    expect([...readOutside(), LIBRARY_PRELOAD].filter((path) => !unpacked.includes(path))).toEqual([])
  })

  it('are the ones verify:app looks for in the package', () => {
    expect([...new Set([...readOutside(), LIBRARY_PRELOAD])].sort()).toEqual([...UNPACKED_PRELOADS].sort())
  })

  it('names a preload the extension library ships', () => {
    const entry = posix(createRequire(import.meta.url).resolve('electron-chrome-extensions'))
    const library = entry.slice(0, entry.lastIndexOf('/dist/'))
    expect(existsSync(join(library, 'dist', 'chrome-extension-api.preload.js'))).toBe(true)
  })
})
