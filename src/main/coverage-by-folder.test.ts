import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

describe('the coverage by folder (scripts/coverage-by-folder.mjs)', () => {
  it('adds the lines of the files of a folder, and says the total', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lucium-coverage-'))
    try {
      const file = (covered: number, total: number) => ({ lines: { covered, total } })
      const report = join(dir, 'coverage-summary.json')
      writeFileSync(report, JSON.stringify({ total: file(4, 8), [join(ROOT, 'src/main/shell/a.ts')]: file(1, 2), [join(ROOT, 'src/main/shell/b.ts')]: file(3, 4), [join(ROOT, 'src/main/index.ts')]: file(0, 2) }))
      const table = execFileSync(process.execPath, [join(ROOT, 'scripts/coverage-by-folder.mjs'), report], { encoding: 'utf8' })
      expect(table).toContain('| src/main/shell | 6 | 66.7 % |')
      expect(table).toContain('| src/main | 2 | 0.0 % |')
      expect(table).toContain('| **All** | 8 | 50.0 % |')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
