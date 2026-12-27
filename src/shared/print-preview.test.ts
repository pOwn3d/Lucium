import { describe, expect, it } from 'vitest'
import { cleanPrintSettings, defaultPrintSettings, parsePageRange, pdfPageCount, printJobOptions, printPdfOptions, printProblem, PRINT_RANGE_MAX, sheetCount, type PrintSettings } from './print-preview'

const printers = [{ name: 'laser', label: 'Laser' }]
const base: PrintSettings = defaultPrintSettings({ printers, backgrounds: true, margins: 'normal' })
const page = { title: '<b>Soupe</b>', url: 'https://ana:secret@example.org/recettes#haut' }

describe('a range of pages', () => {
  it('reads pages and runs of pages', () => {
    expect(parsePageRange('1-2, 4')).toEqual([{ from: 1, to: 2 }, { from: 4, to: 4 }])
  })
  it.each(['', 'a', '0', '3-1', '1,', '1-', '1-2-3', '10001', '1,'.repeat(PRINT_RANGE_MAX)])('refuses %j', (text) => {
    expect(parsePageRange(text)).toBeNull()
  })
  it('is a problem only when the pages are chosen, and two runs are one too many for a printer of a Mac', () => {
    expect(printProblem({ ...base, range: 'x' }, true)).toBeNull()
    expect(printProblem({ ...base, pages: 'some', range: 'x' }, false)).toBe('range')
    const two: PrintSettings = { ...base, pages: 'some', range: '1, 3' }
    expect(printProblem(two, true)).toBe('one-range')
    expect(printProblem(two, false)).toBeNull()
    expect(printProblem({ ...two, destination: '' }, true)).toBeNull()
  })
})

describe('the settings the interface sends', () => {
  it('are kept when every one is offered', () => {
    expect(cleanPrintSettings({ ...base, extra: 1 }, printers)).toEqual(base)
    expect(cleanPrintSettings({ ...base, destination: '' }, printers)?.destination).toBe('')
  })
  it.each<[string, unknown]>([
    ['destination', 'another-printer'], ['destination', 3], ['copies', 0], ['copies', 100], ['copies', 1.5], ['copies', '2'],
    ['pages', 'odd'], ['range', 4], ['range', '1'.repeat(PRINT_RANGE_MAX + 1)], ['paper', 'A0'], ['margins', 'none'], ['scale', 110],
    ['landscape', 'yes'], ['color', null], ['duplex', 1], ['backgrounds', undefined], ['headers', 'no']
  ])('are refused with %s = %j', (key, value) => {
    expect(cleanPrintSettings({ ...base, [key]: value }, printers)).toBeNull()
  })
  it('are refused when they are not an object', () => {
    expect(cleanPrintSettings(null, printers)).toBeNull()
    expect(cleanPrintSettings('x', printers)).toBeNull()
  })
})

describe('what the engine is given', () => {
  it('lays the PDF out with the settings, the title escaped and the address without its password', () => {
    const options = printPdfOptions({ ...base, pages: 'some', range: '1-2, 4', landscape: true, scale: 75, paper: 'A5', margins: 'wide', backgrounds: false }, page, new Date('2026-12-27T10:00:00Z'))
    expect(options).toMatchObject({ pageSize: 'A5', landscape: true, scale: 0.75, pageRanges: '1-2, 4', printBackground: false, displayHeaderFooter: true, margins: { top: 1, bottom: 1.2, left: 1, right: 1 } })
    expect(options.headerTemplate).toContain('&lt;b&gt;Soupe&lt;/b&gt;')
    expect(options.headerTemplate).not.toContain('<b>')
    expect(options.footerTemplate).toContain('https://example.org/recettes<')
    expect(options.footerTemplate).not.toContain('secret')
  })
  it('asks for all the pages when none is chosen, and for no header when they are off', () => {
    const options = printPdfOptions({ ...base, range: '2', headers: false }, page, new Date())
    expect(options.pageRanges).toBe('')
    expect(options.displayHeaderFooter).toBe(false)
  })
  it('prints with no box on the printer chosen, its pages counted from 0', () => {
    const options = printJobOptions({ ...base, copies: 3, color: false, duplex: true, pages: 'some', range: '2-4' }, page)
    expect(options).toMatchObject({ silent: true, deviceName: 'laser', copies: 3, color: false, duplexMode: 'longEdge', pageRanges: [{ from: 1, to: 3 }], margins: { marginType: 'custom', top: 38, bottom: 67 }, header: '<b>Soupe</b>', footer: 'https://example.org/recettes' })
    const plain = printJobOptions({ ...base, headers: false }, page)
    expect(plain.duplexMode).toBe('simplex')
    expect(plain).not.toHaveProperty('pageRanges')
    expect(plain).not.toHaveProperty('header')
  })
})

describe('the count of the sheet', () => {
  it('reads the pages of a PDF, not its page tree', () => {
    const pdf = new TextEncoder().encode('<< /Type /Pages /Count 2 >> << /Type /Page >> <</Type/Page/Parent 1 0 R>>')
    expect(pdfPageCount(pdf)).toBe(2)
    expect(pdfPageCount(new Uint8Array())).toBe(0)
  })
  it('counts the paper that comes out', () => {
    expect(sheetCount(3, { destination: 'laser', duplex: false, copies: 5 })).toBe(15)
    expect(sheetCount(3, { destination: 'laser', duplex: true, copies: 2 })).toBe(4)
    expect(sheetCount(3, { destination: '', duplex: true, copies: 5 })).toBe(3)
  })
})
