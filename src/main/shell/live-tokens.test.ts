// The tokens of the GitLab live folders: sealed by the keychain of this Mac before they are written, never opened but to look, never in a message or a log.
// The keychain is a stand-in that seals by xor-ing with a key of its own (what safeStorage does with the key of the keychain item: another machine cannot open it).

import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SecretBox } from '../sync/secret-box'
import { expectMode } from '../windows.test-support'
import { LIVE_TOKENS_FILE, LiveTokenError, LiveTokens } from './live-tokens'

// Made-up strings of the shape of a token, to look for them where they must never be.
const TOKEN = 'glpat-not-a-real-token-0000'
const OTHER = 'glpat-not-a-real-token-1111'

function keychain(key = 0x5a, available = true): SecretBox & { opened: number; sealed: number } {
  const box = {
    opened: 0,
    sealed: 0,
    available: () => available,
    seal: (plain: Buffer) => {
      box.sealed++
      return Buffer.from(plain.map((byte) => byte ^ key))
    },
    open: (sealed: Buffer) => {
      box.opened++
      return Buffer.from(sealed.map((byte) => byte ^ key))
    }
  }
  return box
}

let dir: string
let path: string
const logs: string[] = []
const make = (box: SecretBox) => new LiveTokens(path, () => box, (message) => logs.push(message))

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-live-tokens-'))
  path = join(dir, LIVE_TOKENS_FILE)
  logs.length = 0
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('keeping the token of a host', () => {
  it('seals it before it writes: the file (0600 where the system has modes) holds the sealed bytes, never the token, and the token comes back through the keychain only', () => {
    const box = keychain()
    const tokens = make(box)
    tokens.set('gitlab.example.fr', TOKEN)
    const text = readFileSync(path, 'utf8')
    expect(text).not.toContain(TOKEN)
    expect(Buffer.from(JSON.parse(text).tokens['gitlab.example.fr'], 'base64').includes(Buffer.from(TOKEN))).toBe(false)
    // Only the file is left: the temporary one it was written under is gone.
    expect(readdirSync(dir)).toEqual([LIVE_TOKENS_FILE])
    expectMode(path, 0o600)
    expect(box.sealed).toBe(1)
    expect(tokens.get('gitlab.example.fr')).toBe(TOKEN)
    expect(box.opened).toBe(1)
  })

  it('is one per host: a second one replaces the first, and another host keeps its own', () => {
    const tokens = make(keychain())
    tokens.set('gitlab.example.fr', TOKEN)
    tokens.set('gitlab.com', OTHER)
    tokens.set('gitlab.example.fr', OTHER)
    expect(tokens.get('gitlab.example.fr')).toBe(OTHER)
    expect(tokens.get('gitlab.com')).toBe(OTHER)
    expect(Object.keys(JSON.parse(readFileSync(path, 'utf8')).tokens).sort()).toEqual(['gitlab.com', 'gitlab.example.fr'])
  })

  it('says whether one is kept without opening it, and forgets it (the file goes with the last one)', () => {
    const box = keychain()
    const tokens = make(box)
    expect(tokens.has('gitlab.example.fr')).toBe(false)
    tokens.set('gitlab.example.fr', TOKEN)
    const opened = box.opened
    expect(tokens.has('gitlab.example.fr')).toBe(true)
    expect(tokens.has('gitlab.com')).toBe(false)
    expect(box.opened).toBe(opened)
    tokens.clear('gitlab.example.fr')
    expect(tokens.has('gitlab.example.fr')).toBe(false)
    expect(readdirSync(dir)).toEqual([])
    expect(tokens.get('gitlab.example.fr')).toBeNull()
  })

  it('writes nothing where the system cannot seal, and says why without a token in the message', () => {
    const tokens = make(keychain(0x5a, false))
    expect(() => tokens.set('gitlab.example.fr', TOKEN)).toThrow(LiveTokenError)
    try {
      tokens.set('gitlab.example.fr', TOKEN)
    } catch (error) {
      expect((error as LiveTokenError).kind).toBe('unavailable')
      expect((error as Error).message).not.toContain(TOKEN)
    }
    expect(readdirSync(dir)).toEqual([])
  })

  it('refuses a host or a token that is not one, and a twenty-first host', () => {
    const tokens = make(keychain())
    expect(() => tokens.set('localhost', TOKEN)).toThrow(LiveTokenError)
    expect(() => tokens.set('gitlab.example.fr', 'bad token')).toThrow(LiveTokenError)
    for (let i = 0; i < 20; i++) tokens.set(`gitlab${i}.example.fr`, TOKEN)
    expect(() => tokens.set('gitlab20.example.fr', TOKEN)).toThrow(expect.objectContaining({ kind: 'full' }))
    // One that is there can still be replaced.
    expect(() => tokens.set('gitlab3.example.fr', OTHER)).not.toThrow()
  })
})

describe('opening a token to look', () => {
  it('fails, with the kind and no token, when this Mac cannot open what another sealed (another key), and logs a kind only', () => {
    make(keychain(0x5a)).set('gitlab.example.fr', TOKEN)
    const elsewhere = make({ ...keychain(0x33), open: () => { throw new Error(`cannot decrypt ${TOKEN}`) } })
    expect(() => elsewhere.get('gitlab.example.fr')).toThrow(expect.objectContaining({ kind: 'unreadable' }))
    expect(logs).toHaveLength(1)
    // The log line names the kind of error, never its message (which could repeat what was being opened).
    expect(logs.join('\n')).not.toContain(TOKEN)
  })

  it('refuses what the keychain gives back when it is not a token (a header is never built from it)', () => {
    const box = keychain()
    const tokens = make(box)
    tokens.set('gitlab.example.fr', TOKEN)
    const bad = make({ ...box, open: () => Buffer.from('x\r\nX-Evil: 1') })
    expect(() => bad.get('gitlab.example.fr')).toThrow(expect.objectContaining({ kind: 'unreadable' }))
  })

  it('answers null for a host that has none, and for a host that is not one', () => {
    const tokens = make(keychain())
    tokens.set('gitlab.example.fr', TOKEN)
    expect(tokens.get('gitlab.com')).toBeNull()
    expect(tokens.get('__proto__')).toBeNull()
    expect(tokens.get('constructor')).toBeNull()
  })
})

describe('a file that is not ours', () => {
  it('counts as no token when it is damaged, from another version, too big, or holds hosts and sealed values that are not valid', () => {
    const tokens = make(keychain())
    for (const content of ['not json', '[]', '{"v":2,"tokens":{}}', '{"v":1,"tokens":[]}', JSON.stringify({ v: 1, tokens: { localhost: 'AAAA', 'gitlab.example.fr': '<script>', 'gitlab.com': 42 } }), JSON.stringify({ v: 1, tokens: { 'gitlab.com': 'A'.repeat(5000) } })]) {
      writeFileSync(path, content)
      expect(tokens.has('gitlab.com'), content.slice(0, 40)).toBe(false)
      expect(tokens.has('localhost'), content.slice(0, 40)).toBe(false)
      expect(tokens.get('gitlab.com'), content.slice(0, 40)).toBeNull()
    }
    writeFileSync(path, `{"v":1,"tokens":{},"pad":"${'x'.repeat(300 * 1024)}"}`)
    expect(tokens.has('gitlab.com')).toBe(false)
    // A look at a damaged file leaves a line in the log: the kind of the error, not its content.
    expect(logs.length).toBeGreaterThan(0)
  })
})
