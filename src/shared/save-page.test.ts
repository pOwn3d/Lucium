import { describe, expect, it } from 'vitest'
import { savePageFilters, savePageFormat } from './save-page'

describe('the format of « Enregistrer la page sous… »', () => {
  it('writes MHTML for a .mhtml or .mht name, in any case', () => {
    for (const path of ['/tmp/a.mhtml', '/tmp/a.mht', 'C:\\x\\A.MHTML']) expect(savePageFormat(path), path).toBe('MHTML')
  })

  it('keeps the complete HTML page for every other name', () => {
    for (const path of ['/tmp/a.html', '/tmp/a.htm', '/tmp/a', '/tmp/a.mhtml.html', '/tmp/mhtml']) expect(savePageFormat(path), path).toBe('HTMLComplete')
  })

  it('offers the complete page first (the default of the box), then the single file', () => {
    expect(savePageFilters().map((filter) => filter.extensions[0])).toEqual(['html', 'mhtml'])
  })
})
