import { describe, expect, it } from 'vitest'
import { formatDecimal } from './i18n'

describe('a number with decimals', () => {
  it('has the decimal mark of its language', () => {
    expect(formatDecimal(1.5, 1, 'fr')).toBe('1,5')
    expect(formatDecimal(1.5, 1, 'es')).toBe('1,5')
    expect(formatDecimal(1.5, 1, 'en')).toBe('1.5')
    expect(formatDecimal(1234.5, 2, 'fr')).toBe('1234,50')
  })
})
