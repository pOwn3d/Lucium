// The signature of the update feed: what a copy believes, and what the publication signs. Every key here is a throw-away pair made by the test;
// the maintainer's private key is in no test and in no file of the repository.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateKeyPairSync } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { UPDATE_FEED_PUBLIC_KEYS } from './update-feed-keys'
import {
  FEED_KEY_FILE,
  MAX_SIGNATURES,
  NEXT_FEED_KEY_FILE,
  PREVIOUS_FEED_KEY_FILE,
  feedKeysIn,
  importFeedKeys,
  keychainKeyStore,
  makeFeedKey,
  newFeedKeyPair,
  publicKeyOfPrivate,
  publicKeyProblems,
  shownFeedKeys,
  signFeedText,
  splitSignedFeed,
  unsignedFeedText,
  verifyFeed,
  type FeedKeyStore,
  type SecurityTool
} from './update-feed-signature'
import { memoryKeyStore } from './update-feed-keys.test-support'

const bytes = (text: string): Buffer => Buffer.from(text, 'utf8')
const FEED = `${JSON.stringify({ currentRelease: '0.3.1', releases: [{ version: '0.3.1', updateTo: { version: '0.3.1', url: 'https://lucium.app/updates/darwin-arm64/Lucium-0.3.1-arm64.zip', notes: 'Été « sûr ».' } }], withdrawn: ['0.3.0'] }, null, 2)}\n`
const pair = newFeedKeyPair()
const other = newFeedKeyPair()

describe('a signed feed', () => {
  const signed = signFeedText(FEED, [pair.privatePem])

  it('is still one JSON object, the feed with its signatures as the last key', () => {
    expect(JSON.parse(signed)).toEqual({ ...JSON.parse(FEED), signatures: [expect.stringMatching(/^[A-Za-z0-9+/]{86}==$/)] })
    expect(signed.startsWith(FEED.slice(0, -3))).toBe(true)
  })

  it('is believed by a copy that carries the key, which then reads exactly the bytes that were signed', () => {
    const verified = verifyFeed(bytes(signed), [pair.publicKey])
    expect(verified.ok && Buffer.from(verified.signed).toString('utf8')).toBe(FEED)
  })

  it('is refused by a copy that carries another key', () => {
    expect(verifyFeed(bytes(signed), [other.publicKey])).toEqual({ ok: false, problem: 'none of its 1 signature(s) is by a key of this build' })
  })

  it('is refused once a byte of it changed: the version, the address, the list of withdrawn versions', () => {
    for (const [from, to] of [['0.3.1', '9.9.9'], ['https://lucium.app/', 'https://lucium.example/'], ['"0.3.0"', '"0.3.1"'], ['Été', 'Ete']] as const) {
      const changed = signed.replace(from, to)
      expect(changed).not.toBe(signed)
      expect(verifyFeed(bytes(changed), [pair.publicKey]).ok, `${from} → ${to}`).toBe(false)
    }
  })

  it('is refused when something follows the signatures or comes between them and the end', () => {
    expect(verifyFeed(bytes(`${signed} `), [pair.publicKey])).toEqual({ ok: false, problem: 'it carries no signature' })
    expect(verifyFeed(bytes(signed.replace(/\n\}\n$/, ',\n  "withdrawn": ["0.3.1"]\n}\n')), [pair.publicKey])).toEqual({ ok: false, problem: 'it carries no signature' })
  })

  it('never lets a key written before the signatures change what is read: only the signed bytes are', () => {
    // A second "signatures" key, or any key, slipped into the body changes the signed bytes: the signature no longer holds.
    const slipped = signed.replace('{\n', '{\n  "signatures": [],\n')
    expect(verifyFeed(bytes(slipped), [pair.publicKey]).ok).toBe(false)
  })

  it('gives back the feed as it was before it was signed', () => {
    expect(unsignedFeedText(signed)).toBe(FEED)
    expect(unsignedFeedText(FEED)).toBe(FEED)
  })
})

describe('a feed without a signature a copy can use', () => {
  it('is refused when it carries none', () => {
    expect(verifyFeed(bytes(FEED), [pair.publicKey])).toEqual({ ok: false, problem: 'it carries no signature' })
    expect(verifyFeed(bytes(''), [pair.publicKey]).ok).toBe(false)
  })

  it('is refused when its signature is not one: too short, or of another shape', () => {
    const fake = FEED.replace(/\n\}\n$/, ',\n  "signatures": ["AAAA"]\n}\n')
    expect(verifyFeed(bytes(fake), [pair.publicKey])).toEqual({ ok: false, problem: 'it carries no signature' })
    const zeros = FEED.replace(/\n\}\n$/, `,\n  "signatures": ["${Buffer.alloc(64).toString('base64')}"]\n}\n`)
    expect(verifyFeed(bytes(zeros), [pair.publicKey])).toEqual({ ok: false, problem: 'none of its 1 signature(s) is by a key of this build' })
  })

  it('is refused by a build that carries no key, signed as it may be', () => {
    const signed = signFeedText(FEED, [pair.privatePem])
    expect(verifyFeed(bytes(signed), [])).toEqual({ ok: false, problem: 'this build carries no public key for the update feed, so it believes none' })
    expect(verifyFeed(bytes(signed), ['not a key']).ok).toBe(false)
  })
})

describe('the change of key', () => {
  const next = newFeedKeyPair()
  const both = signFeedText(FEED, [pair.privatePem, next.privatePem])

  it('a feed signed by the two keys is believed by the copies of before, of the change and of after', () => {
    expect(splitSignedFeed(bytes(both))?.signatures).toHaveLength(2)
    for (const keys of [[pair.publicKey], [pair.publicKey, next.publicKey], [next.publicKey]]) expect(verifyFeed(bytes(both), keys).ok).toBe(true)
  })

  it('a copy that carries the two keys believes a feed signed by either', () => {
    for (const pem of [pair.privatePem, next.privatePem]) expect(verifyFeed(bytes(signFeedText(FEED, [pem])), [pair.publicKey, next.publicKey]).ok).toBe(true)
  })

  it(`a feed carries ${MAX_SIGNATURES} signatures at most, and one at least`, () => {
    const many = Array.from({ length: MAX_SIGNATURES + 1 }, () => newFeedKeyPair().privatePem)
    expect(() => signFeedText(FEED, many)).toThrow(/1 to 4 signatures/)
    expect(() => signFeedText(FEED, [])).toThrow(/1 to 4 signatures/)
    expect(verifyFeed(bytes(signFeedText(FEED, many.slice(0, MAX_SIGNATURES))), [publicKeyOfPrivate(many[MAX_SIGNATURES - 1] as string)]).ok).toBe(true)
  })
})

describe('what is signed', () => {
  it('is an unsigned JSON object that ends as the publication writes it', () => {
    expect(() => signFeedText(JSON.stringify({ currentRelease: '0.3.1' }), [pair.privatePem])).toThrow(/closing brace/)
    expect(() => signFeedText(signFeedText(FEED, [pair.privatePem]), [pair.privatePem])).toThrow(/unsigned/)
    expect(() => signFeedText('[\n  1\n}\n', [pair.privatePem])).toThrow()
    expect(() => signFeedText(`${JSON.stringify({ signatures: [] }, null, 2)}\n`, [pair.privatePem])).toThrow(/without "signatures"/)
  })

  it('is signed by an Ed25519 key only, and a refusal never shows the text of the key', () => {
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'pem', type: 'pkcs8' }).toString()
    expect(() => signFeedText(FEED, [rsa])).toThrow(/a key of the type rsa, not ed25519/)
    const broken = pair.privatePem.replace(/[A-Za-z]/g, 'x')
    let message = ''
    try {
      signFeedText(FEED, [broken])
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toMatch(/^not a private key in PEM/)
    expect(message).not.toContain('xxxx')
  })
})

describe('the list of public keys of a build', () => {
  it('is one key, or two during a change', () => {
    expect(publicKeyProblems([pair.publicKey])).toEqual([])
    expect(publicKeyProblems([pair.publicKey, other.publicKey])).toEqual([])
  })

  it('is refused empty: such a build would believe no feed', () => {
    expect(publicKeyProblems([])).toEqual([expect.stringMatching(/holds no public key.*node scripts\/feed-key\.mjs/)])
  })

  it('is refused with three keys, a key twice, or something that is not a public key', () => {
    expect(publicKeyProblems([pair.publicKey, other.publicKey, newFeedKeyPair().publicKey])).toEqual([expect.stringMatching(/holds 3 public keys: 2 at most/)])
    expect(publicKeyProblems([pair.publicKey, pair.publicKey])).toEqual([expect.stringMatching(/key 2 .* is there twice/)])
    expect(publicKeyProblems(['', pair.publicKey.slice(2), 12])).toHaveLength(4)
    // A private key pasted by mistake is not taken for a public one.
    expect(publicKeyProblems([pair.privatePem])).toEqual([expect.stringMatching(/key 1 .* is not an Ed25519 public key/)])
  })

  it('of the repository is empty or valid: never half filled in', () => {
    expect(UPDATE_FEED_PUBLIC_KEYS.length === 0 ? [] : publicKeyProblems(UPDATE_FEED_PUBLIC_KEYS)).toEqual([])
  })
})

describe('the keys of a publication, in the keychain', () => {
  const folders: string[] = []
  afterEach(() => {
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
  })
  const folderWith = (files: Record<string, string> = {}): string => {
    const dir = mkdtempSync(join(tmpdir(), 'lucium-feed-keys-'))
    folders.push(dir)
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text, { mode: 0o600 })
    return dir
  }
  const signing = (held: Record<string, string>, publicKeys = [pair.publicKey]) => feedKeysIn(folderWith(), publicKeys, memoryKeyStore(held))

  it('refuse to sign while an unencrypted private key is left in the folder, even one the keychain holds too', () => {
    for (const file of [FEED_KEY_FILE, NEXT_FEED_KEY_FILE, PREVIOUS_FEED_KEY_FILE]) {
      const keys = feedKeysIn(folderWith({ [file]: pair.privatePem }), [pair.publicKey], memoryKeyStore({ [FEED_KEY_FILE]: pair.privatePem }))
      expect(keys.sign(FEED), file).toEqual({ ok: false, problem: expect.stringMatching(/private key in a plain file.*node scripts\/feed-key\.mjs --import/) })
    }
    const linked = folderWith()
    symlinkSync(join(linked, 'nowhere'), join(linked, FEED_KEY_FILE))
    expect(feedKeysIn(linked, [pair.publicKey], memoryKeyStore({ [FEED_KEY_FILE]: pair.privatePem })).sign(FEED)).toMatchObject({ ok: false })
  })

  it('sign a feed that the copies believe', () => {
    const keys = signing({ [FEED_KEY_FILE]: pair.privatePem })
    const signed = keys.sign(FEED)
    expect(signed).toMatchObject({ ok: true, keys: 1 })
    expect(signed.ok && verifyFeed(bytes(signed.text), [pair.publicKey]).ok).toBe(true)
    expect(signed.ok && keys.signedPart(signed.text)).toBe(FEED)
  })

  it('sign with the next and the previous key too when they are there', () => {
    const next = newFeedKeyPair()
    const previous = newFeedKeyPair()
    const signed = signing({ [FEED_KEY_FILE]: pair.privatePem, [NEXT_FEED_KEY_FILE]: next.privatePem, [PREVIOUS_FEED_KEY_FILE]: previous.privatePem }, [pair.publicKey, next.publicKey]).sign(FEED)
    expect(signed).toMatchObject({ ok: true, keys: 3 })
    // The copies that only know the key of before still take the feed.
    for (const known of [pair, next, previous]) expect(signed.ok && verifyFeed(bytes(signed.text), [known.publicKey]).ok).toBe(true)
  })

  it('take as ours a feed of the server signed by the previous key, and no other', () => {
    const previous = newFeedKeyPair()
    const keys = signing({ [FEED_KEY_FILE]: pair.privatePem, [PREVIOUS_FEED_KEY_FILE]: previous.privatePem })
    expect(keys.signedPart(signFeedText(FEED, [previous.privatePem]))).toBe(FEED)
    expect(keys.signedPart(signFeedText(FEED, [other.privatePem]))).toBeNull()
    expect(keys.signedPart(FEED)).toBeNull()
  })

  it('refuse to sign without the private key, and say how it is made', () => {
    expect(signing({}).sign(FEED)).toEqual({ ok: false, problem: expect.stringMatching(/keychain holds no feed-key.*node scripts\/feed-key\.mjs/) })
  })

  it('refuse to sign, and sign with no key less, when the keychain cannot be asked', () => {
    const locked: FeedKeyStore = {
      read: (name) => {
        if (name === FEED_KEY_FILE) return pair.privatePem
        throw new Error('the keychain could not be asked')
      },
      add: () => {}
    }
    expect(feedKeysIn(folderWith(), [pair.publicKey], locked).sign(FEED)).toEqual({ ok: false, problem: expect.stringMatching(/the keychain could not be asked/) })
  })

  it('refuse to sign while the builds carry no public key', () => {
    expect(signing({ [FEED_KEY_FILE]: pair.privatePem }, []).sign(FEED)).toEqual({ ok: false, problem: expect.stringMatching(/holds no public key/) })
  })

  it('refuse a private key the builds do not carry the public half of: every copy would refuse the feed', () => {
    expect(signing({ [FEED_KEY_FILE]: other.privatePem }).sign(FEED)).toEqual({ ok: false, problem: expect.stringMatching(/is not in src\/main\/update-feed-keys\.ts/) })
    expect(signing({ [FEED_KEY_FILE]: pair.privatePem, [NEXT_FEED_KEY_FILE]: other.privatePem }).sign(FEED)).toEqual({
      ok: false,
      problem: expect.stringMatching(/feed-key-next .* is not in src\/main\/update-feed-keys\.ts/)
    })
  })

  it('say that what is kept is not a key without showing what it holds', () => {
    const answer = signing({ [FEED_KEY_FILE]: 'SECRET-LOOKING-TEXT' }).sign(FEED)
    expect(answer).toEqual({ ok: false, problem: expect.stringMatching(/cannot be used: not a private key in PEM/) })
    expect(JSON.stringify(answer)).not.toContain('SECRET-LOOKING-TEXT')
  })

  it('never return or print a private key', () => {
    const keys = signing({ [FEED_KEY_FILE]: pair.privatePem })
    const secret = pair.privatePem.split('\n')[1] as string
    expect(JSON.stringify([keys.sign(FEED), keys.sign('not a feed'), keys.signedPart(FEED)])).not.toContain(secret)
  })

  describe('what scripts/feed-key.mjs does with them', () => {
    it('makes a key in the keychain, writes no file, and never replaces one', () => {
      const dir = folderWith()
      const held: Record<string, string> = {}
      const made = makeFeedKey(dir, memoryKeyStore(held), FEED_KEY_FILE)
      const pem = held[FEED_KEY_FILE] as string
      expect(made).toEqual({ ok: true, keys: [{ file: FEED_KEY_FILE, publicKey: publicKeyOfPrivate(pem) }] })
      expect(readdirSync(dir)).toEqual([])
      expect(makeFeedKey(dir, memoryKeyStore(held), FEED_KEY_FILE)).toEqual({ ok: false, problem: expect.stringMatching(/is there already, and is never replaced/) })
      expect(held[FEED_KEY_FILE]).toBe(pem)
    })

    it('makes the key that takes over only beside a first key', () => {
      const held: Record<string, string> = {}
      expect(makeFeedKey(folderWith(), memoryKeyStore(held), NEXT_FEED_KEY_FILE)).toEqual({ ok: false, problem: expect.stringMatching(/--next makes the key that takes over/) })
      expect(held).toEqual({})
    })

    it('makes the key that takes over beside a first key, which stays as it is', () => {
      const held: Record<string, string> = { [FEED_KEY_FILE]: pair.privatePem }
      const made = makeFeedKey(folderWith(), memoryKeyStore(held), NEXT_FEED_KEY_FILE)
      expect(made).toEqual({ ok: true, keys: [{ file: NEXT_FEED_KEY_FILE, publicKey: publicKeyOfPrivate(held[NEXT_FEED_KEY_FILE] as string) }] })
      expect(held[FEED_KEY_FILE]).toBe(pair.privatePem)
      expect(held[NEXT_FEED_KEY_FILE]).not.toBe(pair.privatePem)
    })

    it('imports nothing through a link or a folder left under the name of a key', () => {
      const linked = folderWith({ 'elsewhere.pem': pair.privatePem })
      symlinkSync(join(linked, 'elsewhere.pem'), join(linked, FEED_KEY_FILE))
      const foldered = folderWith()
      mkdirSync(join(foldered, FEED_KEY_FILE))
      for (const dir of [linked, foldered]) {
        const held: Record<string, string> = {}
        expect(importFeedKeys(dir, memoryKeyStore(held))).toEqual({ ok: false, problem: expect.stringMatching(/is not a plain file \(a link or a folder\)/) })
        expect(held).toEqual({})
      }
    })

    it('makes no key beside a plain file of the same name', () => {
      const held: Record<string, string> = {}
      expect(makeFeedKey(folderWith({ [FEED_KEY_FILE]: pair.privatePem }), memoryKeyStore(held), FEED_KEY_FILE)).toEqual({ ok: false, problem: expect.stringMatching(/--import/) })
      expect(held).toEqual({})
    })

    it('brings the keys of the files into the keychain, and leaves the files where they are', () => {
      const dir = folderWith({ [FEED_KEY_FILE]: pair.privatePem, [PREVIOUS_FEED_KEY_FILE]: other.privatePem })
      const held: Record<string, string> = {}
      const expected = { ok: true, keys: [{ file: FEED_KEY_FILE, publicKey: pair.publicKey }, { file: PREVIOUS_FEED_KEY_FILE, publicKey: other.publicKey }] }
      expect(importFeedKeys(dir, memoryKeyStore(held))).toEqual(expected)
      expect(held).toEqual({ [FEED_KEY_FILE]: pair.privatePem, [PREVIOUS_FEED_KEY_FILE]: other.privatePem })
      expect(readdirSync(dir).sort()).toEqual([PREVIOUS_FEED_KEY_FILE, FEED_KEY_FILE].sort())
      // Run again: the same keys are there, nothing changes and nothing is refused.
      expect(importFeedKeys(dir, memoryKeyStore(held))).toEqual(expected)
    })

    it('imports nothing when one file is refused: another key is kept under its name, or it is not a key', () => {
      const kept: Record<string, string> = { [PREVIOUS_FEED_KEY_FILE]: pair.privatePem }
      const taken = importFeedKeys(folderWith({ [FEED_KEY_FILE]: pair.privatePem, [PREVIOUS_FEED_KEY_FILE]: other.privatePem }), memoryKeyStore(kept))
      expect(taken).toEqual({ ok: false, problem: expect.stringMatching(/another key.*never replaced/) })
      expect(kept).toEqual({ [PREVIOUS_FEED_KEY_FILE]: pair.privatePem })
      const held: Record<string, string> = {}
      const broken = importFeedKeys(folderWith({ [FEED_KEY_FILE]: pair.privatePem, [NEXT_FEED_KEY_FILE]: 'SECRET-LOOKING-TEXT' }), memoryKeyStore(held))
      expect(broken).toEqual({ ok: false, problem: expect.stringMatching(/not a private key in PEM/) })
      expect(JSON.stringify(broken)).not.toContain('SECRET-LOOKING-TEXT')
      expect(held).toEqual({})
      expect(importFeedKeys(folderWith(), memoryKeyStore(held))).toEqual({ ok: false, problem: expect.stringMatching(/No key file of the feed/) })
    })

    it('shows the public keys only', () => {
      expect(shownFeedKeys(memoryKeyStore({ [FEED_KEY_FILE]: pair.privatePem }))).toEqual({ ok: true, keys: [{ file: FEED_KEY_FILE, publicKey: pair.publicKey }] })
      expect(shownFeedKeys(memoryKeyStore({}))).toEqual({ ok: false, problem: expect.stringMatching(/No key of the feed/) })
    })
  })
})

describe('the keychain of the Mac, as the keys use it', () => {
  /** Stands for /usr/bin/security: no test ever asks the real one. */
  const fakeSecurity = (options: { status?: number; drops?: boolean } = {}) => {
    const items = new Map<string, string>()
    const commands: string[][] = []
    const run: SecurityTool = (args, input) => {
      commands.push(args)
      if (options.status !== undefined) return { status: options.status, stdout: '' }
      if (args[0] === '-i') {
        const [, , service, , account, , value] = (input ?? '').trim().split(' ') as string[]
        if (!options.drops) items.set(`${service}/${account}`, value as string)
        return { status: 0, stdout: '' }
      }
      const value = items.get(`${args[2]}/${args[4]}`)
      return value === undefined ? { status: 44, stdout: '' } : { status: 0, stdout: `${value}\n` }
    }
    return { run, commands, items }
  }

  it('keeps a key and gives it back, with no part of it among the arguments of a process', () => {
    const tool = fakeSecurity()
    const store = keychainKeyStore(tool.run)
    expect(store.read(FEED_KEY_FILE)).toBeNull()
    store.add(FEED_KEY_FILE, pair.privatePem)
    expect(store.read(FEED_KEY_FILE)).toBe(pair.privatePem)
    expect([...tool.items.keys()]).toEqual(['lucium-update-feed-key/feed-key'])
    const stored = [...tool.items.values()][0] as string
    expect(JSON.stringify(tool.commands)).not.toContain(stored.slice(20, 60))
  })

  it('tells a keychain that cannot be asked from a key that is not there', () => {
    expect(() => keychainKeyStore(fakeSecurity({ status: 36 }).run).read(FEED_KEY_FILE)).toThrow(/keychain could not be asked.*36/)
  })

  it('reads back what it keeps, and says when the key was not kept', () => {
    expect(() => keychainKeyStore(fakeSecurity({ drops: true }).run).add(FEED_KEY_FILE, pair.privatePem)).toThrow(/was not kept/)
  })
})
