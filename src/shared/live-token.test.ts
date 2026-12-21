import { describe, expect, it } from 'vitest'
import { LIVE_TOKEN_MAX, isLiveToken, parseLiveTokenRequest } from './live-token'

// Not a token: a made-up string of the shape of one.
const TOKEN = 'glpat-not-a-real-token-0000'

describe('a token as the sheet may hand it over', () => {
  it('is a run of letters, digits, hyphens, dots and underscores, from 8 characters to the bound', () => {
    for (const ok of [TOKEN, 'abcdefgh', 'a.b-c_d1', 'x'.repeat(LIVE_TOKEN_MAX)]) expect(isLiveToken(ok), ok.slice(0, 20)).toBe(true)
    for (const bad of ['', 'short', 'x'.repeat(LIVE_TOKEN_MAX + 1), 'glpat abc12345', 'glpat-abc\n12345', 'glpat-abc12345\r\nX-Evil: 1', 'glpat-é12345678', 'glpat-<b>12345', 42, null, undefined, ['abcdefgh']]) expect(isLiveToken(bad), String(bad)).toBe(false)
  })
})

describe('what the channel of the token accepts', () => {
  it('reads `has`, `clear` and `set` for a host, trims the token, and nothing else', () => {
    expect(parseLiveTokenRequest({ op: 'has', host: 'gitlab.example.fr' })).toEqual({ op: 'has', host: 'gitlab.example.fr' })
    expect(parseLiveTokenRequest({ op: 'clear', host: 'gitlab.example.fr:8443' })).toEqual({ op: 'clear', host: 'gitlab.example.fr:8443' })
    expect(parseLiveTokenRequest({ op: 'set', host: 'gitlab.com', token: `  ${TOKEN}\n` })).toEqual({ op: 'set', host: 'gitlab.com', token: TOKEN })
    // A field more is no part of a request: it is dropped, never kept.
    expect(parseLiveTokenRequest({ op: 'has', host: 'gitlab.com', token: TOKEN, get: true })).toEqual({ op: 'has', host: 'gitlab.com' })
  })

  it('refuses a host that is not a GitLab host of the state, a token that is not one, an unknown operation, and anything that is not a record', () => {
    const refused: unknown[] = [
      { op: 'set', host: 'gitlab.com', token: '' },
      { op: 'set', host: 'gitlab.com' },
      { op: 'set', host: 'gitlab.com', token: 'bad token' },
      { op: 'set', host: 'gitlab.com', token: 12345678 },
      { op: 'has', host: 'localhost' },
      { op: 'has', host: 'GitLab.com' },
      { op: 'has', host: 'https://gitlab.com' },
      { op: 'has', host: 42 },
      { op: 'has' },
      { op: 'get', host: 'gitlab.com' },
      { op: 'read', host: 'gitlab.com' },
      { host: 'gitlab.com' },
      null,
      undefined,
      'has',
      42,
      [{ op: 'has', host: 'gitlab.com' }]
    ]
    for (const raw of refused) expect(parseLiveTokenRequest(raw), JSON.stringify(raw)).toBeNull()
  })
})
