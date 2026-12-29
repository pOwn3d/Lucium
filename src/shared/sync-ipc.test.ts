// The check of what the Settings page « Synchronisation » may ask (docs/synchronisation.md §13.1, AGENTS.md §6: the main process revalidates every IPC message).
import { describe, expect, it } from 'vitest'
import { DEFAULT_SYNC_CATEGORIES, FOLDER_PHRASE_LIMIT, parseSyncRequest, SYNC_CATEGORIES } from './sync-ipc'

describe('parseSyncRequest: what is accepted', () => {
  it.each([
    [{ kind: 'status' }],
    [{ kind: 'pair-start' }],
    [{ kind: 'pair-close' }],
    [{ kind: 'copy-address' }],
    [{ kind: 'copy-code' }],
    [{ kind: 'leave' }],
    [{ kind: 'enable', on: true }],
    [{ kind: 'enable', on: false }],
    [{ kind: 'category', category: 'archive', on: true }],
    [{ kind: 'answer', allow: true }],
    [{ kind: 'answer', allow: false }],
    [{ kind: 'answer', allow: true, shareToday: true }],
    [{ kind: 'answer', allow: true, shareToday: false }],
    [{ kind: 'forget', id: 'iphone-0000000001' }]
  ])('%j', (request) => {
    expect(parseSyncRequest(request)).toEqual(request)
  })

  it('accepts every category, and only them', () => {
    for (const category of SYNC_CATEGORIES) expect(parseSyncRequest({ kind: 'category', category, on: false })).toEqual({ kind: 'category', category, on: false })
    for (const category of ['', 'Structure', 'history', 'openTabs', 'passwords', 'locks', '__proto__', 1, null, undefined, ['structure']]) expect(parseSyncRequest({ kind: 'category', category, on: true }), String(category)).toBeNull()
  })
})

describe('parseSyncRequest: what is refused', () => {
  it.each([
    ['nothing', undefined],
    ['null', null],
    ['a text', 'status'],
    ['a number', 1],
    ['a list', [{ kind: 'status' }]],
    ['no kind', {}],
    ['a kind that does not exist', { kind: 'export-key' }],
    ['a kind with a different case', { kind: 'Status' }],
    ['a copy that brings its own text', { kind: 'copy-code', text: 'x' }],
    ['a copy of the address that brings its own text', { kind: 'copy-address', text: 'x' }],
    // The window of the Mac is gone (docs/synchronisation.md §6.1): nothing the page sends opens, prolongs or closes the listening.
    ['the old request to open the window', { kind: 'open-window' }],
    ['the old request to prolong the window', { kind: 'prolong' }],
    ['the old request to close the window', { kind: 'close-window' }],
    ['a kind that is not a text', { kind: 3 }],
    ['an inherited kind', Object.create({ kind: 'status' }) as unknown],
    ['a field more on a request with no field', { kind: 'status', extra: 1 }],
    ['a field more on enable', { kind: 'enable', on: true, password: 'x' }],
    ['enable with a text for on', { kind: 'enable', on: 'true' }],
    ['enable with no value', { kind: 'enable' }],
    ['enable with a number', { kind: 'enable', on: 1 }],
    ['category with no on', { kind: 'category', category: 'structure' }],
    ['category with a text for on', { kind: 'category', category: 'structure', on: 'yes' }],
    ['answer with no value', { kind: 'answer' }],
    ['answer with a text', { kind: 'answer', allow: 'allow' }],
    ['answer with a box that is not a boolean', { kind: 'answer', allow: true, shareToday: 'yes' }],
    ['answer with a box and another field', { kind: 'answer', allow: true, shareToday: true, extra: 1 }],
    ['forget with no identifier', { kind: 'forget' }],
    ['forget with an identifier with a space', { kind: 'forget', id: 'a b' }],
    ['forget with an identifier of 65 characters', { kind: 'forget', id: 'a'.repeat(65) }],
    ['forget with an empty identifier', { kind: 'forget', id: '' }],
    ['forget with a path', { kind: 'forget', id: '../../etc/passwd' }],
    ['forget with a number', { kind: 'forget', id: 5 }]
  ])('%s', (_name, request) => {
    expect(parseSyncRequest(request)).toBeNull()
  })

  it('refuses an array that carries a kind of its own: a plain object is all there is', () => {
    expect(parseSyncRequest(Object.assign([], { kind: 'status' }))).toBeNull()
    expect(parseSyncRequest(Object.assign([], { kind: 'enable', on: true }))).toBeNull()
  })

  it('never lets a field of the page choose a path, a port, an address, a key or a secret: the requests carry none', () => {
    for (const field of ['path', 'port', 'host', 'address', 'key', 'secret', 'fingerprint', 'file']) expect(parseSyncRequest({ kind: 'status', [field]: 'x' }), field).toBeNull()
  })
})

describe('the defaults of the categories [Q2]', () => {
  it('tick the structure alone', () => {
    expect(DEFAULT_SYNC_CATEGORIES).toEqual({ structure: true, settings: false, archive: false, todayTabs: false })
    expect(Object.keys(DEFAULT_SYNC_CATEGORIES)).toEqual([...SYNC_CATEGORIES])
  })
})

describe('parseSyncRequest: the folder of the Macs', () => {
  const phrase = 'une phrase assez longue'

  it('takes each request of the folder as it is', () => {
    for (const request of [
      { kind: 'folder-enable', on: true },
      { kind: 'folder-enable', on: false },
      { kind: 'folder-choose' },
      { kind: 'folder-passphrase', passphrase: phrase, confirmation: null },
      { kind: 'folder-passphrase', passphrase: phrase, confirmation: phrase },
      { kind: 'folder-forget' },
      { kind: 'folder-keep-phrase', on: true },
      { kind: 'folder-keep-phrase', on: false },
      { kind: 'folder-new-identity' },
      { kind: 'folder-read' },
      { kind: 'folder-conflicts' },
      { kind: 'folder-conflict-restore', id: '["tab","t","customTitle"]' }
    ]) expect(parseSyncRequest(request)).toEqual(request)
  })

  it('refuses a request of the folder that is not exactly one of them', () => {
    for (const request of [
      { kind: 'folder-enable' },
      { kind: 'folder-enable', on: 'yes' },
      // The page names no path: the dialog of the system does.
      { kind: 'folder-choose', path: '/tmp' },
      { kind: 'folder-passphrase', passphrase: phrase },
      { kind: 'folder-passphrase', passphrase: '', confirmation: null },
      { kind: 'folder-passphrase', passphrase: 'x'.repeat(100_000), confirmation: null },
      { kind: 'folder-passphrase', passphrase: 42, confirmation: null },
      // A group starts with the same phrase twice.
      { kind: 'folder-passphrase', passphrase: phrase, confirmation: `${phrase}!` },
      { kind: 'folder-passphrase', passphrase: phrase, confirmation: null, extra: 1 },
      { kind: 'folder-forget', id: 'a' },
      { kind: 'folder-keep-phrase' },
      { kind: 'folder-keep-phrase', on: 'yes' },
      { kind: 'folder-keep-phrase', on: true, passphrase: phrase },
      { kind: 'folder-new-identity', id: 'a' },
      { kind: 'folder-read', path: '/tmp' },
      { kind: 'folder-conflicts', id: 'x' },
      { kind: 'folder-conflict-restore' },
      { kind: 'folder-conflict-restore', id: '' },
      { kind: 'folder-conflict-restore', id: 'x'.repeat(1025) },
      { kind: 'folder-conflict-restore', id: 'x', value: 'y' }
    ]) expect(parseSyncRequest(request), JSON.stringify(request).slice(0, 80)).toBeNull()
  })
})

describe('parseSyncRequest: the pairing code of the folder', () => {
  const code = 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z'

  it('takes the two requests that carry no field, the one that carries the phrase typed once, and the one that carries the code pasted with its phrase', () => {
    for (const request of [
      { kind: 'folder-code-new', passphrase: 'quatre mots que je retiendrai' },
      { kind: 'folder-code-show' },
      { kind: 'folder-code-rotate' },
      { kind: 'folder-code-join', code, passphrase: 'quatre mots que je retiendrai' },
      { kind: 'folder-code-join', code: ' abcde fghij klmno pqrst uvwxy z\n', passphrase: 'x'.repeat(FOLDER_PHRASE_LIMIT) },
      // A group begun by 1.1.25 has the code alone.
      { kind: 'folder-code-join', code, passphrase: null }
    ]) expect(parseSyncRequest(request)).toEqual(request)
  })

  it('refuses what is not exactly one of them: a field more, a code chosen by the page, a text that cannot be a code', () => {
    for (const request of [
      // A new group needs its phrase; the page chooses no code, and a phrase that would push code and phrase past the limit of the seal is refused here.
      { kind: 'folder-code-new' },
      { kind: 'folder-code-new', passphrase: '' },
      { kind: 'folder-code-new', passphrase: null },
      { kind: 'folder-code-new', passphrase: 'x'.repeat(FOLDER_PHRASE_LIMIT + 1) },
      { kind: 'folder-code-new', passphrase: 'quatre mots', code },
      { kind: 'folder-code-show', extra: 1 },
      // The code is made by the main process: no request carries one to use for a new group or for a rotation.
      { kind: 'folder-code-rotate', code },
      { kind: 'folder-code-join' },
      { kind: 'folder-code-join', code },
      { kind: 'folder-code-join', passphrase: 'quatre mots que je retiendrai' },
      { kind: 'folder-code-join', code: '', passphrase: null },
      { kind: 'folder-code-join', code: 42, passphrase: null },
      { kind: 'folder-code-join', code: null, passphrase: null },
      { kind: 'folder-code-join', code: 'a phrase that is not a code', passphrase: null },
      { kind: 'folder-code-join', code: 'ABCDE-FGHIJ-1', passphrase: null },
      { kind: 'folder-code-join', code: `${code}${'A'.repeat(100)}`, passphrase: null },
      { kind: 'folder-code-join', code, passphrase: '' },
      { kind: 'folder-code-join', code, passphrase: 7 },
      { kind: 'folder-code-join', code, passphrase: 'x'.repeat(FOLDER_PHRASE_LIMIT + 1) },
      { kind: 'folder-code-join', code, passphrase: null, confirmation: code },
      Object.create({ kind: 'folder-code-new', passphrase: 'quatre mots que je retiendrai' }) as unknown
    ]) expect(parseSyncRequest(request), JSON.stringify(request)?.slice(0, 80)).toBeNull()
  })
})
