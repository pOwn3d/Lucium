import { describe, expect, it, vi } from 'vitest'
import { documentName, jsonDocumentKind, jsonFileUrl, namesJsonFile } from './json-document'

const answer = (type: string | null, url = 'https://example.org/api/items', more: Record<string, string> = {}, statusCode = 200) => ({
  url,
  statusCode,
  responseHeaders: { ...(type === null ? {} : { 'Content-Type': [type] }), ...Object.fromEntries(Object.entries(more).map(([name, value]) => [name, [value]])) }
})

describe('which main documents may be JSON', () => {
  it('takes the types that are JSON, with or without a charset, whatever the case of the name or of the type', () => {
    for (const type of ['application/json', 'application/json; charset=utf-8', 'APPLICATION/JSON', 'text/json', 'application/ld+json', 'application/problem+json', 'application/vnd.api+json', 'application/geo+json', 'application/hal+json;profile=x']) {
      expect(jsonDocumentKind(answer(type)), type).toBe('json')
    }
    expect(jsonDocumentKind({ url: 'https://example.org/a', responseHeaders: { 'content-type': 'application/json' } })).toBe('json')
    expect(jsonDocumentKind({ url: 'https://example.org/a', responseHeaders: { 'CONTENT-TYPE': ['application/json'] } })).toBe('json')
  })

  it('leaves alone a page of any other type: nothing is looked at beyond its type', () => {
    for (const type of ['text/html', 'text/html; charset=utf-8', 'application/xhtml+xml', 'application/pdf', 'image/png', 'application/javascript', 'application/jsonp', 'application/json-seq', 'text/css', 'application/octet-stream']) {
      expect(jsonDocumentKind(answer(type, 'https://example.org/data.json')), type).toBeNull()
    }
    // `+json` alone is no type.
    expect(jsonDocumentKind(answer('+json'))).toBeNull()
    expect(jsonDocumentKind({ url: 'https://example.org/a' })).toBeNull()
  })

  it('guesses from the end of the address when the type says nothing or says plain text: the page then decides', () => {
    for (const url of ['https://example.org/data.json', 'https://example.org/a/b.GEOJSON', 'http://localhost:3000/x.jsonld', 'https://example.org/data.json?v=3#top']) {
      expect(jsonDocumentKind(answer('text/plain; charset=utf-8', url)), url).toBe('maybe')
      expect(jsonDocumentKind(answer(null, url)), url).toBe('maybe')
    }
    expect(jsonDocumentKind(answer('text/plain', 'https://example.org/notes.txt'))).toBeNull()
    expect(jsonDocumentKind(answer(null, 'https://example.org/api/items'))).toBeNull()
    // A query that ends like a file name does not name one.
    expect(jsonDocumentKind(answer('text/plain', 'https://example.org/api?file=data.json'))).toBeNull()
  })

  it('leaves a download alone, whatever its type', () => {
    expect(jsonDocumentKind(answer('application/json', 'https://example.org/a', { 'Content-Disposition': 'attachment; filename="a.json"' }))).toBeNull()
    expect(jsonDocumentKind(answer('text/plain', 'https://example.org/a.json', { 'content-disposition': 'Attachment' }))).toBeNull()
    expect(jsonDocumentKind(answer('application/json', 'https://example.org/a', { 'Content-Disposition': 'inline' }))).toBe('json')
  })

  it('leaves alone a status that carries no document: a redirect, no content', () => {
    for (const status of [301, 302, 307, 204, 205]) expect(jsonDocumentKind(answer('application/json', 'https://example.org/a', {}, status)), String(status)).toBeNull()
    // An error answer with a JSON body is a document Chromium shows as text: the viewer looks at it.
    for (const status of [200, 201, 400, 404, 500]) expect(jsonDocumentKind(answer('application/json', 'https://example.org/a', {}, status)), String(status)).toBe('json')
  })
})

describe('a JSON file on the disk', () => {
  it('is told by its address, which has no answer to carry a type', () => {
    expect(jsonFileUrl('file:///Users/me/data.json')).toBe(true)
    expect(jsonFileUrl('file:///Users/me/a.geojson')).toBe(true)
    expect(jsonFileUrl('file:///Users/me/notes.txt')).toBe(false)
    expect(jsonFileUrl('https://example.org/data.json')).toBe(false)
    expect(jsonFileUrl('view-source:file:///Users/me/data.json')).toBe(false)
    expect(namesJsonFile('https://example.org/data.json')).toBe(true)
  })
})

describe('the name of a document', () => {
  it('is the last part of its path, decoded, and nothing when there is none', () => {
    expect(documentName('https://example.org/api/boutique.json?x=1#y')).toBe('boutique.json')
    expect(documentName('https://example.org/a/caf%C3%A9.json')).toBe('café.json')
    expect(documentName('https://example.org/')).toBe('')
    expect(documentName('https://example.org/' + 'a'.repeat(200))).toHaveLength(80)
  })

  it('says why it gives none for an address that cannot be decoded', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(documentName('https://example.org/%E0%A4%A')).toBe('')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[json-view]'), expect.any(String))
    warn.mockRestore()
  })
})
