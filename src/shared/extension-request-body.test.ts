import { describe, expect, it } from 'vitest'
import { REQUEST_BODY_MAX, requestBodyOf } from './extension-request-body'

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text)
const text = (buffer: ArrayBuffer): string => new TextDecoder().decode(buffer)

describe('requestBodyOf', () => {
  it('is nothing for a request with no body', () => {
    expect(requestBodyOf(undefined)).toBeUndefined()
    expect(requestBodyOf([])).toBeUndefined()
  })

  it('hands over the bytes, as copies the extension owns', () => {
    const original = bytes('{"a":1}')
    const body = requestBodyOf([{ bytes: original }])!
    expect(body.raw).toHaveLength(1)
    expect(body.formData).toBeUndefined()
    expect(text(body.raw![0]!.bytes!)).toBe('{"a":1}')
    original[0] = 0x7a
    expect(text(body.raw![0]!.bytes!)).toBe('{"a":1}')
  })

  it('names a file by its own name, never by its path on this machine, and leaves out what it cannot read', () => {
    const body = requestBodyOf([{ file: '/Users/jane/Documents/secret.pdf' }, { blobUUID: 'x' }])!
    expect(body.raw).toEqual([{ file: 'secret.pdf' }])
  })

  it('is an error, and not the data, past the bound', () => {
    const body = requestBodyOf([{ bytes: new Uint8Array(REQUEST_BODY_MAX) }, { bytes: bytes('x') }])!
    expect(body).toEqual({ error: 'The body of the request is too large to be handed over.' })
    expect(requestBodyOf([{ bytes: new Uint8Array(REQUEST_BODY_MAX) }])!.raw).toHaveLength(1)
  })
})

describe('requestBodyOf, a form', () => {
  const crlf = (...lines: string[]): string => lines.join('\r\n')

  it('decodes an urlencoded form into formData, and then hands over no raw bytes', () => {
    const body = requestBodyOf([{ bytes: bytes('q=hello+world&tag=a&tag=b%26c&empty=&caf%C3%A9=%E2%82%AC') }])!
    expect(body).toEqual({ formData: { q: ['hello world'], tag: ['a', 'b&c'], empty: [''], café: ['€'] } })
    expect(body.raw).toBeUndefined()
  })

  it('decodes a form that came in several parts as one', () => {
    expect(requestBodyOf([{ bytes: bytes('a=1&') }, { bytes: bytes('b=2') }])).toEqual({ formData: { a: ['1'], b: ['2'] } })
  })

  it('keeps a field called __proto__ as a field, not as the prototype of the result', () => {
    const body = requestBodyOf([{ bytes: bytes('__proto__=x') }])!
    expect(Object.keys(body.formData!)).toEqual(['__proto__'])
    expect(Object.getPrototypeOf(body.formData)).toBe(Object.prototype)
  })

  it('leaves what is not a well-formed urlencoded form to the raw bytes', () => {
    for (const text of ['{"a":"b=c"}', 'hello', 'a=1&b', 'a=b=c', '=x', 'a=%zz', 'a=%FF', 'a=1 b', 'YWJj==']) {
      const body = requestBodyOf([{ bytes: bytes(text) }])!
      expect(body.formData, text).toBeUndefined()
      expect(body.raw, text).toHaveLength(1)
    }
  })

  it('does not read a form out of a body that holds a file or a blob next to its bytes', () => {
    const body = requestBodyOf([{ bytes: bytes('a=1') }, { file: '/Users/jane/x.txt' }])!
    expect(body.formData).toBeUndefined()
    expect(body.raw).toEqual([{ bytes: expect.any(ArrayBuffer) }, { file: 'x.txt' }])
  })

  const multipart = crlf('--XyZ', 'Content-Disposition: form-data; name="title"', '', 'Café', '--XyZ', 'Content-Disposition: form-data; name="tag"', '', 'one', '--XyZ', 'Content-Disposition: form-data; name="tag"', '', 'two', '--XyZ--', '')

  it('decodes a multipart form', () => {
    expect(requestBodyOf([{ bytes: bytes(multipart) }])).toEqual({ formData: { title: ['Café'], tag: ['one', 'two'] } })
  })

  it('names a file field by the name of its file, never by a path nor by its content, whether the file came as a part or inside the bytes', () => {
    const head = crlf('--B', 'Content-Disposition: form-data; name="doc"; filename="C:\\Users\\jane\\secret.pdf"', 'Content-Type: application/pdf', '', '')
    const tail = crlf('', '--B', 'Content-Disposition: form-data; name="note"', '', 'hi', '--B--', '')
    const apart = requestBodyOf([{ bytes: bytes(head) }, { file: '/Users/jane/secret.pdf' }, { bytes: bytes(tail) }])!
    expect(apart).toEqual({ formData: { doc: ['secret.pdf'], note: ['hi'] } })
    expect(JSON.stringify(apart)).not.toContain('jane')
    const inside = requestBodyOf([{ bytes: bytes(`${head}SECRET CONTENT${tail}`) }])!
    expect(inside).toEqual({ formData: { doc: ['secret.pdf'], note: ['hi'] } })
    expect(JSON.stringify(inside)).not.toContain('SECRET')
  })

  it('is not a form when the closing delimiter is missing, a part names no field, or it is not form-data', () => {
    for (const text of [
      crlf('--B', 'Content-Disposition: form-data; name="a"', '', 'x', ''),
      crlf('--B', 'Content-Type: text/plain', '', 'x', '--B--', ''),
      crlf('--B', 'Content-Disposition: form-data', '', 'x', '--B--', ''),
      crlf('--B', 'Content-Disposition: attachment; name="a"', '', 'x', '--B--', '')
    ]) {
      const body = requestBodyOf([{ bytes: bytes(text) }])!
      expect(body.formData, text).toBeUndefined()
      expect(body.raw, text).toHaveLength(1)
    }
  })

  it('still refuses a form past the bound', () => {
    expect(requestBodyOf([{ bytes: bytes(`a=${'x'.repeat(REQUEST_BODY_MAX)}`) }])).toEqual({ error: 'The body of the request is too large to be handed over.' })
  })
})
