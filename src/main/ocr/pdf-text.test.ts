import { deflateSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pdfTextLayer } from './pdf-text'

const pdf = (body: string, stream?: Buffer): Buffer => Buffer.concat([Buffer.from(`%PDF-1.7\n${body}`, 'latin1'), ...(stream ? [stream, Buffer.from('\nendstream\nendobj\n')] : [])])
const objStm = (content: string): Buffer => deflateSync(Buffer.from(content, 'latin1'))

describe('whether a PDF has text of its own, without a system that says so', () => {
  it('finds a font written in the clear', () => {
    expect(pdfTextLayer(pdf('4 0 obj << /Type /Font /Subtype /Type1 >> endobj'))).toBe('text')
    expect(pdfTextLayer(pdf('4 0 obj << /BaseFont /Helvetica >> endobj'))).toBe('text')
  })

  it('finds a font packed in an object stream', () => {
    expect(pdfTextLayer(pdf('5 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\n', objStm('4 0 << /Type/Font >>')))).toBe('text')
  })

  it('says a document of pictures has none', () => {
    expect(pdfTextLayer(pdf('3 0 obj << /Type /XObject /Subtype /Image >> endobj /FontDescriptorX'))).toBe('none')
    expect(pdfTextLayer(pdf('5 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\n', objStm('3 0 << /Type /Page >>')))).toBe('none')
  })

  it('does not claim to know when an object stream cannot be opened', () => {
    expect(pdfTextLayer(pdf('5 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\n', Buffer.from('not compressed')))).toBe('unknown')
  })
})

describe('a document made to make the look slow', () => {
  afterEach(() => vi.restoreAllMocks())

  /** How often the end of a stream was looked for: each look reads the rest of the document. */
  const searches = (document: Buffer): { read: string; ends: number } => {
    const spy = vi.spyOn(String.prototype, 'indexOf')
    const read = pdfTextLayer(document)
    const ends = spy.mock.calls.filter(([what]) => what === 'endstream').length
    spy.mockRestore()
    return { read, ends }
  }
  const headers = '/Type/ObjStm stream\n'.repeat(20_000)

  it('looks for the end of the streams once, whatever their number', () => {
    expect(searches(pdf(headers))).toEqual({ read: 'unknown', ends: 1 })
    expect(searches(pdf(`${headers}endstream`))).toEqual({ read: 'unknown', ends: 1 })
  })

  const stream = (content: Buffer): Buffer => Buffer.concat([Buffer.from('/Type/ObjStm stream\n'), content, Buffer.from('\nendstream\n')])
  const withFont = stream(objStm('/Type /Font'))

  it('counts what could not be opened in the bound of what is opened', () => {
    const tooLarge = stream(deflateSync(Buffer.alloc(16 * 1024 * 1024 + 1)))
    expect(pdfTextLayer(Buffer.concat([tooLarge, withFont]))).toBe('text')
    expect(pdfTextLayer(Buffer.concat([tooLarge, tooLarge, tooLarge, tooLarge, withFont]))).toBe('unknown')
  })

  it('stops after a number of object streams that no document needs', () => {
    const many = Array.from({ length: 4096 }, () => stream(objStm('nothing')))
    expect(pdfTextLayer(Buffer.concat([...many, withFont]))).toBe('unknown')
  })

  // Headers inside one stream share its end: opening each would read the same bytes again, as many times as there are headers.
  it('does not open a stream that starts inside the one before', () => {
    const nested = stream(Buffer.concat([Buffer.from('/Type/ObjStm stream\n'), objStm('/Type /Font')]))
    expect(pdfTextLayer(nested)).toBe('unknown')
    expect(pdfTextLayer(Buffer.concat([nested, withFont]))).toBe('text')
  })
})
