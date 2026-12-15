// The file one Mac hands to another: the round trip with a real snapshot and a real cipher, the sequence that only grows, the passphrase, the two formats that are
// never taken for each other, and every way a file chosen by hand can be hostile (too large, too deep, too many values, altered, costly, nonsense inside).
// The cheapest cost a file may ask for is used throughout (N = 2^14).

import { createCipheriv, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { restoredState } from '@shared/sidebar-state'
import type { SyncSnapshot } from '@shared/sync-snapshot'
import { EXPORT_FILE_MAX, ExportCryptoError, checkEnvelope, decryptExport, deriveKeys, encryptExport, frame, isEncryptedExport, macOf, type ScryptParams } from './export-crypto'
import {
  MAC_SYNC_FORMAT,
  MAC_SYNC_LIMITS,
  MAC_SYNC_PASSPHRASE_MIN,
  MacSyncError,
  assertEnvelopeShape,
  checkMacSyncPassphrase,
  envelopeMax,
  openMacSyncText,
  readMacSyncFile,
  sealMacSyncFile,
  writeMacSyncFile,
  type MacSyncContent
} from './mac-sync-file'
import { MarkBook } from './sync/marks'
import { NOW, stateOf } from './sync/session-rig.test-support'
import { snapshotOf, trackedViewOf } from './sync/state-view'
import { cleanSnapshot } from './sync/inbound-filter'
import { tempDir } from './temp-dir'

const CHEAP: ScryptParams = { N: 2 ** 14, r: 8, p: 1 }
const PHRASE = 'une phrase secrète assez longue'
const OPEN = { now: NOW }

let dir = ''
let logged: string[] = []
beforeEach(() => {
  dir = tempDir('lucium-mac-sync-')
  logged = []
  for (const method of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')))
})
afterEach(() => vi.restoreAllMocks())

// A real snapshot, as a session freezes it: one space set aside, one pinned tab with an address.
const state = stateOf({
  spaces: [{ id: 's1', name: 'Travail' }, { id: 's2', name: 'Secret' }],
  tabs: [
    { id: 't1', spaceId: 's1', anchorUrl: 'https://confidentiel.example/compte', pinned: true },
    { id: 't2', spaceId: 's2', anchorUrl: 'https://cache.example/', pinned: true }
  ]
})
const snapshot = ((): SyncSnapshot => {
  const marks = new MarkBook('mac-a')
  marks.update(trackedViewOf(state), NOW)
  return snapshotOf(state, marks, { categories: new Set(['structure']), withheld: new Set(['s2']), base: null })
})()

const content = (over: Partial<MacSyncContent> = {}): MacSyncContent => ({
  mac: { id: 'mac-a', name: 'Mac de Camille' },
  sequence: 3,
  writtenAt: NOW,
  categories: ['structure'],
  withheld: ['s2'],
  snapshot,
  ...over
})
const seal = (over: Partial<MacSyncContent> = {}, phrase = PHRASE) => sealMacSyncFile(content(over), phrase, { params: CHEAP })

/** A file of this format around ANY text, made with the same primitives, so that what a reader does with content a writer would refuse can be tried. */
async function sealRaw(json: string, format: string = MAC_SYNC_FORMAT, phrase = PHRASE): Promise<string> {
  const salt = randomBytes(16)
  const nonce = randomBytes(12)
  const header = Buffer.from(JSON.stringify([format, 1, 'scrypt', CHEAP.N, CHEAP.r, CHEAP.p, salt.toString('base64'), 'aes-256-gcm', nonce.toString('base64')]), 'utf8')
  const { key, macKey } = await deriveKeys(phrase, salt, CHEAP)
  const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 })
  cipher.setAAD(header)
  const body = Buffer.concat([cipher.update(frame(Buffer.from(json, 'utf8'))), cipher.final()])
  return JSON.stringify({
    format,
    version: 1,
    kdf: { name: 'scrypt', ...CHEAP, salt: salt.toString('base64') },
    cipher: { name: 'aes-256-gcm', nonce: nonce.toString('base64') },
    check: macOf(macKey, header).toString('base64'),
    data: Buffer.concat([body, cipher.getAuthTag()]).toString('base64')
  })
}
const rawContent = (over: Record<string, unknown> = {}): string => JSON.stringify({ kind: MAC_SYNC_FORMAT, mac: { id: 'mac-a', name: 'Mac' }, sequence: 1, writtenAt: NOW, categories: [], withheld: [], snapshot, ...over })

const kindOf = async (run: () => Promise<unknown>): Promise<string> => {
  try {
    await run()
  } catch (error) {
    if (error instanceof MacSyncError || error instanceof ExportCryptoError) {
      expect(error.message).not.toContain(PHRASE)
      return error.kind
    }
    throw error
  }
  return 'no error'
}

describe('the round trip', () => {
  it('writes a file and reads back the Mac, the sequence, the time, the categories, the spaces set aside and the snapshot', async () => {
    const path = join(dir, 'mac.lucium-sync')
    await writeMacSyncFile(path, content(), PHRASE, { params: CHEAP })
    const read = await readMacSyncFile(path, PHRASE, OPEN)
    expect(read).toMatchObject({ mac: { id: 'mac-a', name: 'Mac de Camille' }, sequence: 3, writtenAt: NOW, categories: ['structure'], withheld: ['s2'] })
    expect(read.snapshot).toEqual(cleanSnapshot(snapshot, NOW).snapshot)
    expect(read.snapshot.entities['tab']?.['t1']?.fields).toMatchObject({ anchorUrl: 'https://confidentiel.example/compte' })
    // What the writer set aside is not in the snapshot, and the reader says so.
    expect(read.snapshot.entities['space']?.['s2']).toBeUndefined()
    expect(read.snapshot.entities['tab']?.['t2']).toBeUndefined()
    expect(read.refused).toEqual([])
  })

  it('shows nothing of the content in the file, and the passphrase is nowhere', async () => {
    const text = await seal()
    for (const secret of ['confidentiel', 'Camille', 'mac-a', 'Travail', PHRASE]) expect(text).not.toContain(secret)
    const envelope = JSON.parse(text) as Record<string, unknown>
    expect(envelope['format']).toBe(MAC_SYNC_FORMAT)
    await openMacSyncText(text, PHRASE, OPEN)
    expect(logged.join('\n')).not.toContain(PHRASE)
  })

  it('uses a new salt and a new nonce for every file', async () => {
    const a = JSON.parse(await seal()) as { kdf: { salt: string }; cipher: { nonce: string } }
    const b = JSON.parse(await seal()) as { kdf: { salt: string }; cipher: { nonce: string } }
    expect(a.kdf.salt).not.toBe(b.kdf.salt)
    expect(a.cipher.nonce).not.toBe(b.cipher.nonce)
  })

  it('cleans the snapshot for this Mac as a session does: an entity whose mark is a week ahead is left out and listed', async () => {
    const ahead = `${String(NOW + 8 * 86_400_000).padStart(13, '0')}-0001-mac-a`
    const bad: SyncSnapshot = { ...snapshot, entities: { ...snapshot.entities, tab: { ...snapshot.entities['tab'], t1: { fields: snapshot.entities['tab']!['t1']!.fields, stamps: { anchorUrl: ahead } } } } }
    const read = await openMacSyncText(await seal({ snapshot: bad }), PHRASE, OPEN)
    expect(read.snapshot.entities['tab']?.['t1']).toBeUndefined()
    expect(read.refused).toContainEqual({ kind: 'tab', id: 't1', reason: 'future-mark' })
  })
})

describe('the passphrase', () => {
  it('is at least twelve characters, counted after NFKC, and refused otherwise on writing', async () => {
    expect(MAC_SYNC_PASSPHRASE_MIN).toBe(12)
    expect(await kindOf(() => seal({}, 'x'.repeat(11)))).toBe('weak-passphrase')
    expect(await kindOf(() => seal({}, 'é'.repeat(11)))).toBe('weak-passphrase')
    // Eleven letters written as a letter and its accent are twenty-two code points, and eleven characters once normalized: counted after NFKC, they are too few.
    expect(await kindOf(() => seal({}, 'e\u0301'.repeat(11)))).toBe('weak-passphrase')
    await expect(seal({}, 'e\u0301'.repeat(12))).resolves.toContain(MAC_SYNC_FORMAT)
    expect(await kindOf(async () => checkMacSyncPassphrase(undefined))).toBe('weak-passphrase')
    expect(await kindOf(() => seal({}, 'x'.repeat(2000)))).toBe('weak-passphrase')
    expect(checkMacSyncPassphrase('x'.repeat(12))).toHaveLength(12)
    await expect(seal({}, 'x'.repeat(12))).resolves.toContain(MAC_SYNC_FORMAT)
  })

  it('a wrong one is refused, and says nothing of the right one', async () => {
    const text = await seal()
    expect(await kindOf(() => openMacSyncText(text, 'une autre phrase longue', OPEN))).toBe('wrong-passphrase')
    expect(await kindOf(() => openMacSyncText(text, '', OPEN))).toBe('wrong-passphrase')
    expect(logged.join('\n')).not.toContain(PHRASE)
  })
})

describe('the sequence', () => {
  it('refuses a file that is not above the last one seen for that Mac, and accepts one that is', async () => {
    const lastSeen = (id: string): number | null => (id === 'mac-a' ? 5 : null)
    expect(await kindOf(async () => openMacSyncText(await seal({ sequence: 4 }), PHRASE, { ...OPEN, lastSeen }))).toBe('stale-sequence')
    expect(await kindOf(async () => openMacSyncText(await seal({ sequence: 5 }), PHRASE, { ...OPEN, lastSeen }))).toBe('stale-sequence')
    await expect(openMacSyncText(await seal({ sequence: 6 }), PHRASE, { ...OPEN, lastSeen })).resolves.toMatchObject({ sequence: 6 })
  })

  it('is kept per Mac: the last one seen for another Mac does not count, and a Mac never seen is accepted', async () => {
    const lastSeen = (id: string): number | null => (id === 'mac-b' ? 99 : null)
    await expect(openMacSyncText(await seal({ sequence: 1 }), PHRASE, { ...OPEN, lastSeen })).resolves.toMatchObject({ sequence: 1 })
    await expect(openMacSyncText(await seal({ sequence: 1 }), PHRASE, OPEN)).resolves.toMatchObject({ sequence: 1 })
    // The other way round: a file of the Mac that was seen at 99 is judged against 99, not against what is known of another Mac.
    const fromB = await seal({ mac: { id: 'mac-b', name: 'Autre Mac' }, sequence: 1 })
    expect(await kindOf(() => openMacSyncText(fromB, PHRASE, { ...OPEN, lastSeen }))).toBe('stale-sequence')
  })

  it('cannot be rewritten from outside: it is sealed with the content', async () => {
    const text = JSON.parse(await seal({ sequence: 1 })) as { data: string }
    const swapped = { ...(JSON.parse(await seal({ sequence: 9 })) as object), data: text.data }
    // The header is the one of the file of sequence 9, so the passphrase is the right one; the content under it is not the one it seals.
    expect(await kindOf(() => openMacSyncText(JSON.stringify(swapped), PHRASE, OPEN))).toBe('tampered')
  })
})

describe('the two formats are never taken for each other', () => {
  it('refuses an export of the data, sealed or plain', async () => {
    const sealed = await encryptExport('{"version":1}', PHRASE, { params: CHEAP })
    expect(await kindOf(() => openMacSyncText(sealed, PHRASE, OPEN))).toBe('is-an-export')
    expect(await kindOf(() => openMacSyncText('{"version":1,"spaces":[],"tabs":[]}', PHRASE, OPEN))).toBe('not-a-mac-file')
  })

  it('is not an export: the export code does not read it, and a restore finds no state in it', async () => {
    const envelope: unknown = JSON.parse(await seal())
    expect(isEncryptedExport(envelope)).toBe(false)
    expect(() => checkEnvelope(envelope)).toThrow(ExportCryptoError)
    expect(restoredState(envelope)).toBeNull()
  })

  it('does not become one by renaming the format: the name is in what the MAC and the cipher cover', async () => {
    const asExport = { ...(JSON.parse(await seal()) as object), format: 'lucium-export' }
    expect(await kindOf(() => decryptExport(asExport, PHRASE))).toBe('wrong-passphrase')
    const asMac = { ...(JSON.parse(await encryptExport('{}', PHRASE, { params: CHEAP })) as object), format: MAC_SYNC_FORMAT }
    expect(await kindOf(() => openMacSyncText(JSON.stringify(asMac), PHRASE, OPEN))).toBe('wrong-passphrase')
  })
})

describe('a file made by hand', () => {
  it('is refused when it is not JSON, not an object, or of another version or algorithm', async () => {
    expect(await kindOf(() => openMacSyncText('not json', PHRASE, OPEN))).toBe('not-a-mac-file')
    expect(await kindOf(() => openMacSyncText('[]', PHRASE, OPEN))).toBe('not-a-mac-file')
    const good = JSON.parse(await seal()) as Record<string, unknown>
    expect(await kindOf(() => openMacSyncText(JSON.stringify({ ...good, version: 2 }), PHRASE, OPEN))).toBe('unsupported')
    expect(await kindOf(() => openMacSyncText(JSON.stringify({ ...good, cipher: { name: 'aes-128-cbc', nonce: 'AAAA' } }), PHRASE, OPEN))).toBe('unsupported')
    expect(await kindOf(() => openMacSyncText(JSON.stringify({ ...good, check: 'not base64' }), PHRASE, OPEN))).toBe('not-a-mac-file')
  })

  it('is refused before any key is derived when it asks for an absurd cost', async () => {
    const good = JSON.parse(await seal()) as { kdf: object }
    for (const kdf of [{ N: 2 ** 22 }, { N: 2 ** 14, r: 64 }, { N: 2 ** 14, p: 64 }, { N: 1000 }, { N: 2 ** 10 }]) {
      expect(await kindOf(() => openMacSyncText(JSON.stringify({ ...good, kdf: { ...good.kdf, ...kdf } }), PHRASE, OPEN)), JSON.stringify(kdf)).toBe('too-costly')
    }
  })

  it('is refused when the sealed bytes were altered, or cut short', async () => {
    const good = JSON.parse(await seal()) as { data: string }
    // One character changed in the padding that follows the content (the middle), and one inside the content itself (near the start): only the
    // authentication tag of the cipher catches the second, the frame catches the first.
    for (const at of [Math.floor(good.data.length / 2), 24]) {
      const flipped = good.data.slice(0, at) + (good.data[at] === 'A' ? 'B' : 'A') + good.data.slice(at + 1)
      expect(await kindOf(() => openMacSyncText(JSON.stringify({ ...good, data: flipped }), PHRASE, OPEN)), `at ${at}`).toBe('tampered')
    }
    expect(await kindOf(() => openMacSyncText(JSON.stringify({ ...good, data: good.data.slice(0, 8) }), PHRASE, OPEN))).toBe('not-a-mac-file')
  })

  it('is refused when what is sealed is not the content of a file of this kind', async () => {
    for (const json of ['not json', '[]', '{}', JSON.stringify({ kind: 'lucium-export' }), rawContent({ kind: 'other' })]) {
      expect(await kindOf(async () => openMacSyncText(await sealRaw(json), PHRASE, OPEN)), json).toBe('invalid-content')
    }
  })

  it('is refused for a Mac whose identifier, name, sequence, time, categories or spaces are not valid', async () => {
    const cases: Array<Record<string, unknown>> = [
      { mac: { id: '../etc', name: 'Mac' } },
      { mac: { id: 'a'.repeat(65), name: 'Mac' } },
      { mac: { id: 'mac-a', name: '' } },
      { mac: { id: 'mac-a', name: 'x'.repeat(81) } },
      { mac: { id: 'mac-a', name: 'Mac\u0000' } },
      { mac: 'mac-a' },
      { sequence: 0 },
      { sequence: 1.5 },
      { sequence: '2' },
      { sequence: Number.MAX_SAFE_INTEGER + 1 },
      { writtenAt: -1 },
      { writtenAt: 'now' },
      { categories: ['structure', 'structure'] },
      { categories: ['passwords'] },
      { categories: 'structure' },
      { withheld: [3] },
      { withheld: [''] },
      { withheld: Array.from({ length: 1001 }, (_, i) => `s${i}`) },
      { snapshot: null }
    ]
    for (const over of cases) {
      expect(await kindOf(async () => openMacSyncText(await sealRaw(rawContent(over)), PHRASE, OPEN)), JSON.stringify(over).slice(0, 80)).toBe('invalid-content')
    }
  })

  it('is refused when a name of the snapshot is an inherited one, through parseSnapshot', async () => {
    const hostile = '{"entities":{"__proto__":{"x":{"fields":{},"stamps":{}}}}}'
    const json = `{"kind":"${MAC_SYNC_FORMAT}","mac":{"id":"mac-a","name":"Mac"},"sequence":1,"writtenAt":${NOW},"categories":[],"withheld":[],"snapshot":${hostile}}`
    expect(await kindOf(async () => openMacSyncText(await sealRaw(json), PHRASE, OPEN))).toBe('invalid-content')
    expect(({} as Record<string, unknown>)['x']).toBeUndefined()
  })

  it('is refused when it is nested too deep, in the content or in a field, before the snapshot is read', async () => {
    const nest = (depth: number): unknown => (depth === 0 ? 1 : [nest(depth - 1)])
    const withField = (value: unknown): Record<string, unknown> => ({ snapshot: { entities: { tab: { t: { fields: { deep: value }, stamps: {} } } }, tombstones: {}, order: {}, orderStamps: {} } })
    // Far too deep: the walk stops it.
    expect(await kindOf(async () => openMacSyncText(await sealRaw(rawContent(withField(nest(500)))), PHRASE, OPEN))).toBe('too-deep')
    // Just over what a field may hold (32): `parseSnapshot` refuses it.
    expect(await kindOf(async () => openMacSyncText(await sealRaw(rawContent(withField(nest(33)))), PHRASE, OPEN))).toBe('invalid-content')
    // Within it: read.
    await expect(openMacSyncText(await sealRaw(rawContent(withField(nest(20)))), PHRASE, OPEN)).resolves.toMatchObject({ sequence: 1 })
  })

  it('is refused when it holds more values than a session may (the bytes do not bound the work)', async () => {
    const text = await seal()
    const small = { ...OPEN, limits: { values: 20 } }
    expect(await kindOf(() => openMacSyncText(text, PHRASE, small))).toBe('too-large')
    await expect(openMacSyncText(text, PHRASE, { ...OPEN, limits: { values: 100_000 } })).resolves.toMatchObject({ sequence: 3 })
  })

  it('is refused when it is larger than a file may be: the file before it is read, the content once opened', async () => {
    const path = join(dir, 'mac.lucium-sync')
    writeFileSync(path, await seal())
    expect(await kindOf(() => readMacSyncFile(path, PHRASE, { ...OPEN, limits: { fileBytes: 200 } }))).toBe('too-large')
    expect(await kindOf(() => openMacSyncText(readFileSync(path, 'utf8'), PHRASE, { ...OPEN, limits: { contentBytes: 1000 } }))).toBe('too-large')
    // The sealed bytes are weighed from their text before they are decoded: a file whose sealed part is far over what the bound allows says so, rather than
    // being taken for a malformed one.
    const heavy = await sealRaw(rawContent({ withheld: Array.from({ length: 900 }, (_, index) => `space-${index}-${'x'.repeat(30)}`) }))
    expect(await kindOf(() => openMacSyncText(heavy, PHRASE, { ...OPEN, limits: { contentBytes: 1000 } }))).toBe('too-large')
    await expect(readMacSyncFile(path, PHRASE, OPEN)).resolves.toMatchObject({ sequence: 3 })
  })

  it('is refused when a file chosen is a folder, or is not there', async () => {
    const folder = join(dir, 'folder')
    mkdirSync(folder)
    expect(await kindOf(() => readMacSyncFile(folder, PHRASE, OPEN))).toBe('not-a-mac-file')
    await expect(readMacSyncFile(join(dir, 'missing'), PHRASE, OPEN)).rejects.toThrow(/cannot read/)
  })
})

describe('a file of the folder is hostile: its shape and its weight are looked at before anything is built from its text', () => {
  /** The calls of `JSON.parse` on this very text: what the memory of a hostile file is spent on. */
  const parsesOf = (spy: { mock: { calls: unknown[][] } }, text: string): number => spy.mock.calls.filter(([one]) => one === text).length

  it.each([
    ['nothing but opening brackets', '['.repeat(1_048_576)],
    ['a million empty arrays', `[${'[],'.repeat(350_000)}[]]`],
    ['objects nested three deep', '{"a":{"b":{"c":1}}}'],
    ['a list in the envelope', '{"format":"lucium-mac-sync","kdf":{"salt":[1]}}'],
    ['a million members', `{${Array.from({ length: 150_000 }, (_, index) => `"k${index}":1`).join(',')}}`],
    ['a closing brace that opens nothing', '}}}}{{{{{{'],
    ['a string that never ends', '{"format":"lucium-mac-sync'],
    ['a string whose quote is escaped to the end', '{"format":"a\\\"b']
  ])('refuses %s without parsing it', async (_what, text) => {
    const parse = vi.spyOn(JSON, 'parse')
    expect(await kindOf(() => openMacSyncText(text, PHRASE, OPEN))).toBe('not-a-mac-file')
    expect(parsesOf(parse, text)).toBe(0)
    expect(() => assertEnvelopeShape(text)).toThrow(MacSyncError)
  })

  it('reads a file of this kind, and what is inside its strings is not counted: brackets, braces, commas and quotes escaped in a name', async () => {
    // A name of the Mac is sealed, but the clear part holds strings too: the shape check must skip them, whatever they hold.
    const odd = '{"format":"x[{,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,","note":"a \\\" ] }} ,","kdf":{"n":1},"cipher":{"n":1}}'
    expect(() => assertEnvelopeShape(odd)).not.toThrow()
    expect(() => assertEnvelopeShape(`\ufeff${odd}`)).not.toThrow()
    const text = await seal()
    expect(() => assertEnvelopeShape(text)).not.toThrow()
    await expect(openMacSyncText(text, PHRASE, OPEN)).resolves.toMatchObject({ sequence: 3 })
  })

  it('does not parse a hostile file chosen by hand either', async () => {
    const path = join(dir, 'hostile.lucium-sync')
    const text = '['.repeat(1_048_576)
    writeFileSync(path, text)
    const parse = vi.spyOn(JSON, 'parse')
    expect(await kindOf(() => readMacSyncFile(path, PHRASE, OPEN))).toBe('not-a-mac-file')
    expect(parsesOf(parse, text)).toBe(0)
  })

  it('weighs a file at most what an envelope of a content of the largest size can weigh, not what an export may (64 MiB)', async () => {
    expect(MAC_SYNC_LIMITS.fileBytes).toBe(envelopeMax(MAC_SYNC_LIMITS.contentBytes))
    expect(MAC_SYNC_LIMITS.fileBytes).toBeLessThan(EXPORT_FILE_MAX)
    // No honest file is heavier than the bound of its content says: a content of exactly the bound, sealed.
    for (const bytes of [1, 1000, 5000, 70_000, 1_000_000]) {
      const text = await sealRaw('x'.repeat(bytes))
      expect(Buffer.byteLength(text, 'utf8')).toBeLessThanOrEqual(envelopeMax(bytes))
    }
  })
})

describe('what is refused on writing, so that no file is written that the other Mac cannot open', () => {
  it('refuses a content that a reader would refuse', async () => {
    expect(await kindOf(() => seal({ sequence: 0 }))).toBe('invalid-content')
    expect(await kindOf(() => seal({ mac: { id: 'mac/a', name: 'Mac' } }))).toBe('invalid-content')
    expect(await kindOf(() => seal({ categories: ['structure', 'structure'] }))).toBe('invalid-content')
    expect(await kindOf(() => seal({ snapshot: { ...snapshot, order: { 'tabs:s1:-': [3 as unknown as string] } } }))).toBe('invalid-content')
  })

  it('refuses a content over the bound, and a cost over the bound', async () => {
    expect(await kindOf(() => sealMacSyncFile(content(), PHRASE, { params: CHEAP, limits: { contentBytes: 100 } }))).toBe('too-large')
    expect(await kindOf(() => sealMacSyncFile(content(), PHRASE, { params: CHEAP, limits: { values: 5 } }))).toBe('too-large')
    expect(await kindOf(() => sealMacSyncFile(content(), PHRASE, { params: CHEAP, limits: { fileBytes: 100 } }))).toBe('too-large')
    expect(await kindOf(() => sealMacSyncFile(content(), PHRASE, { params: { N: 2 ** 30, r: 8, p: 1 } }))).toBe('too-costly')
  })
})
