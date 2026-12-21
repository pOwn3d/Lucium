// The addresses that cross the synchronisation (docs/synchronisation.md §10.6): no credential, no token parameter, a web page only.
import { describe, expect, it } from 'vitest'
import { cleanSyncAddress, isSensitiveParameter, sendableAddress } from './sync-address'

describe('cleanSyncAddress', () => {
  it('refuses an address with a user name or a password', () => {
    for (const url of ['https://user:pass@host.example/', 'https://user@host.example/', 'http://:secret@host.example/']) expect(cleanSyncAddress(url), url).toBeNull()
  })

  it('refuses what is not a web page', () => {
    for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'lucium://x', 'https://', 'not a url', 42, undefined]) expect(cleanSyncAddress(url), String(url)).toBeNull()
  })

  it.each(['token', 'access_token', 'id_token', 'auth', 'key', 'sig', 'code', 'password', 'session', 'sessionid', 'TOKEN', 'my_api_token', 'X-Amz-Signature'])('takes the parameter %s off the query', (name) => {
    expect(cleanSyncAddress(`https://h.example/p?a=1&${name}=VALEUR&b=2`)).toBe('https://h.example/p?a=1&b=2')
  })

  it('takes a parameter whose name is written in percent escapes, and one that does not decode', () => {
    expect(cleanSyncAddress('https://h.example/?%74oken=X&a=1')).toBe('https://h.example/?a=1')
    expect(cleanSyncAddress('https://h.example/?%E0%A4%A=X&token=Y&a=1')).toBe('https://h.example/?%E0%A4%A=X&a=1')
  })

  it('takes the pairs of a fragment (an OAuth return) and keeps the others', () => {
    expect(cleanSyncAddress('https://h.example/cb#access_token=X&state=ok')).toBe('https://h.example/cb#state=ok')
    expect(cleanSyncAddress('https://h.example/cb#access_token=X')).toBe('https://h.example/cb')
  })

  it('leaves a clean address exactly as it is, a plain anchor included', () => {
    for (const url of ['https://h.example/', 'https://h.example/p?a=1&b=2#section', 'https://h.example/p?', 'https://h.example/a%20b?q=caf%C3%A9']) expect(cleanSyncAddress(url), url).toBe(url)
  })

  it('does not take the parameters that only look like one', () => {
    expect(cleanSyncAddress('https://h.example/?keyword=a&codes=b&tokenizer=c&author=d')).toBe('https://h.example/?keyword=a&codes=b&tokenizer=c&author=d')
    expect(isSensitiveParameter('keyword')).toBe(false)
  })
})

describe('sendableAddress', () => {
  it('takes the credentials and the token parameters off, rather than losing the page', () => {
    expect(sendableAddress('https://user:pass@h.example/p?token=X&a=1')).toBe('https://h.example/p?a=1')
  })
  it('returns what is not a web address as it is, and a clean one untouched', () => {
    expect(sendableAddress('lucium://x')).toBe('lucium://x')
    expect(sendableAddress(3)).toBe(3)
    expect(sendableAddress('https://h.example/p?a=1#s')).toBe('https://h.example/p?a=1#s')
  })
})
