import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SAFE_LISTS_MAX_AGE_DAYS, safeListsProblem } from './release-gate'

const sources = (builtAt: unknown) => JSON.stringify({ builtAt, lists: {} })
const at = new Date('2026-12-27T12:00:00Z')

describe('the lists of safe browsing are renewed with each version', () => {
  it('refuses the snapshot of 22 November in a build of 27 December', () => {
    expect(safeListsProblem(sources('2026-11-22'), at)).toMatch(/35 days old/)
  })

  it('accepts a snapshot of the week, the last day included', () => {
    expect(safeListsProblem(sources('2026-12-27'), at)).toBeNull()
    expect(safeListsProblem(sources('2026-12-20'), at)).toBeNull()
    expect(safeListsProblem(sources('2026-12-19'), at)).toMatch(new RegExp(`more than ${SAFE_LISTS_MAX_AGE_DAYS}`))
  })

  it('refuses what gives no date', () => {
    for (const text of ['', '{}', 'null', sources(''), sources('yesterday'), sources(42)]) expect(safeListsProblem(text, at), text).toMatch(/no date/)
  })

  it('is asked by the build of a release, before anything is built', () => {
    const script = readFileSync(resolve(__dirname, '../../scripts/build-drm-release.sh'), 'utf8')
    const check = script.indexOf('node scripts/check-safe-lists.mjs')
    expect(check).toBeGreaterThan(-1)
    expect(check).toBeLessThan(script.indexOf('Step 0'))
    expect(script.slice(check - 200, check + 300)).toMatch(/exit 1/)
  })
})
