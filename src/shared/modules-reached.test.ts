// A module of src/shared that no test reaches runs in no test at all: the coverage measure would give it zero. No figure is asked for (see
// vitest.config.mts); only that each module is imported by a test, directly or through another module. Imports are followed, nothing is measured.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SHARED = join(ROOT, 'src/shared')

const walk = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    return statSync(path).isDirectory() ? (name === 'node_modules' ? [] : walk(path)) : /\.tsx?$/.test(name) ? [path] : []
  })

/** The file an import names, for the two ways this project writes it (relative, or `@shared/…`); null for a package. */
function resolved(from: string, name: string): string | null {
  const base = name.startsWith('@shared/') ? join(SHARED, name.slice('@shared/'.length)) : name.startsWith('.') ? resolve(dirname(from), name) : null
  if (base === null) return null
  return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find((path) => existsSync(path) && statSync(path).isFile()) ?? null
}

const IMPORTED = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"]([^'"\n?]+)['"]/g
/** An import of types only runs nothing: it does not count as reaching a module. */
const TYPES_ONLY = /\b(?:import|export)\s+type\s[^'"]*?from\s+['"][^'"\n]+['"]/g

describe('the modules of src/shared', () => {
  it('are each reached by a test', () => {
    const queue = ['src', 'scripts', 'tests'].flatMap((folder) => walk(join(ROOT, folder))).filter((path) => /\.(test|spec|test-support)\.tsx?$/.test(path))
    const reached = new Set(queue)
    while (queue.length > 0) {
      const file = queue.pop()!
      for (const match of readFileSync(file, 'utf8').replace(TYPES_ONLY, '').matchAll(IMPORTED)) {
        const next = resolved(file, match[1]!)
        if (next !== null && !reached.has(next)) (reached.add(next), queue.push(next))
      }
    }
    // A module that declares types only has nothing to run.
    const runs = (path: string): boolean => /^(?:export\s+)?(?:async\s+)?(?:const|let|function|class|enum)\s/m.test(readFileSync(path, 'utf8'))
    const modules = walk(SHARED).filter((path) => !/(test-support|\.test|lint-witness|\.d)\.tsx?$/.test(path) && runs(path))
    expect(modules.length).toBeGreaterThan(200)
    expect(modules.filter((path) => !reached.has(path)).map((path) => relative(ROOT, path))).toEqual([])
  })
})
