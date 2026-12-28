import { describe, expect, it } from 'vitest'
import { finalPathOf, partPathOf } from './download-part'

describe('the waiting name of a download', () => {
  it('goes on and comes off', () => {
    expect(partPathOf('/d/a.pdf')).toBe('/d/a.pdf.lcpart')
    expect(finalPathOf('/d/a.pdf.lcpart')).toBe('/d/a.pdf')
  })

  it('leaves a path without it alone', () => {
    expect(finalPathOf('/d/a.pdf')).toBe('/d/a.pdf')
  })
})
