import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formatComparisonCode } from './pairing-code-format'

describe('formatComparisonCode', () => {
  it('draws the six characters in two groups of three', () => {
    expect(formatComparisonCode('ABCDEF')).toBe('ABC DEF')
    expect(formatComparisonCode('Q2W7ZK')).toBe('Q2W 7ZK')
    expect(formatComparisonCode('')).toBe('')
  })

  it('is what the sheet of the Mac shows', () => {
    const sheet = readFileSync(new URL('../renderer/SyncSettings.tsx', import.meta.url), 'utf8')
    expect(sheet).toContain('{formatComparisonCode(status.confirm.code)}')
    expect(sheet).not.toContain('{status.confirm.code}')
  })
})
