// "Exporter pour un autre Mac…" and "Fusionner depuis un fichier…" without the windows: two Macs of this code, each with its own state, marks, bases and ledger in a folder of
// its own, hand a real sealed file to each other. What is asserted is what a person would see: nothing of this Mac is erased by a merge, the state is written only by the patch
// of the synchronisation and only after the copy, and every refusal leaves everything as it was.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { reduce } from '@shared/sidebar'
import type { SyncPatch } from '@shared/sidebar-sync'
import { MAC_SYNC_PASSPHRASE_MIN, openMacSyncText } from './mac-sync-file'
import {
  MAC_FILE_CATEGORIES,
  MAC_PASSPHRASE_TRIES,
  MacSyncLedger,
  mergeFromMacFile,
  writeForAnotherMac,
  type MacSyncPorts,
  type MergeHooks,
  type MergeSummary
} from './mac-sync-exchange'
import type { ScryptParams } from './export-crypto'
import { BaseStore } from './sync/bases'
import { MarkStore } from './sync/mark-store'
import { NOW, stateOf, type Seed } from './sync/session-rig.test-support'
import { tempDir } from './temp-dir'

const CHEAP: ScryptParams = { N: 2 ** 14, r: 8, p: 1 }
const PHRASE = 'une phrase secrète assez longue'
// Searched for in sealed files and logs: long, with characters base64 never writes, so it cannot show up by chance.
const SECRET_TAB = 'tb1-plaintext-marker-7f3a9c2e'

let logged: string[] = []
let clock = NOW
beforeEach(() => {
  logged = []
  clock = NOW
  setLanguage('fr')
  for (const method of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')))
})
afterEach(() => vi.restoreAllMocks())

/** One Mac: its state moves only through the reducer, as the application's does; what it did is recorded in order. */
class Mac {
  state: SidebarState
  readonly dir = tempDir('lucium-mac-exchange-')
  readonly events: string[] = []
  readonly applied: SyncPatch[] = []
  readonly locked = new Set<string>()
  appLocked = false
  backupFailure: string | null = null
  readonly ports: MacSyncPorts

  constructor(
    readonly id: string,
    seed: Seed
  ) {
    this.state = stateOf(seed)
    this.ports = {
      host: {
        state: () => this.state,
        apply: (patch) => {
          this.events.push('apply')
          this.applied.push(patch)
          this.state = reduce(this.state, { type: 'sync/apply', patch }, { now: clock, newId: () => 'made' })
        },
        isSpaceLocked: (spaceId) => this.locked.has(spaceId),
        isAppLocked: () => this.appLocked
      },
      ledger: new MacSyncLedger(join(this.dir, 'mac-sync.json'), () => id),
      marks: new MarkStore(join(this.dir, 'mac-sync-marks.json')),
      bases: new BaseStore(this.dir),
      deviceName: () => `Mac ${id}`,
      now: () => clock,
      lockedSpaces: () => [...this.locked],
      backUpState: () => {
        this.events.push('backup')
        return this.backupFailure
      },
      seal: { params: CHEAP }
    }
  }

  tabs = (): string[] => this.state.tabs.map((tab) => tab.id).sort()
  spaces = (): string[] => this.state.spaces.map((space) => space.id).sort()

  /** The person closes a tab: the state loses it, as the reducer does. */
  closeTab(id: string): void {
    this.state = { ...this.state, tabs: this.state.tabs.filter((tab) => tab.id !== id) }
  }

  async writeTo(name: string, passphrase = PHRASE): Promise<string> {
    const path = join(this.dir, name)
    const written = await writeForAnotherMac(this.ports, path, passphrase)
    expect(written.ok).toBe(true)
    return path
  }
}

const hooks = (over: Partial<MergeHooks> = {}): MergeHooks & { summaries: MergeSummary[] } => {
  const summaries: MergeSummary[] = []
  return {
    askPassphrase: async () => PHRASE,
    confirm: async (summary) => {
      summaries.push(summary)
      return true
    },
    ...over,
    summaries
  }
}

/** Mac A has its own space and tabs; Mac B has others. Nothing is shared: a merge that replaced A's state would erase all of A. */
const apart = (): { a: Mac; b: Mac } => ({
  a: new Mac('mac-a', { spaces: [{ id: 'sa', name: 'Travail de A' }], tabs: [{ id: 'ta1', spaceId: 'sa' }, { id: 'ta2', spaceId: 'sa' }] }),
  b: new Mac('mac-b', { spaces: [{ id: 'sb', name: 'Maison de B' }], tabs: [{ id: SECRET_TAB, spaceId: 'sb' }, { id: 'tb2', spaceId: 'sb' }] })
})

describe('merging a file of another Mac erases nothing of this Mac', () => {
  it('keeps every space and tab of this Mac, adds the ones of the other, and writes through the patch of the synchronisation only, after the question and the copy', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    const answers = hooks({
      confirm: async () => {
        a.events.push('question')
        return true
      }
    })
    const outcome = await mergeFromMacFile(a.ports, file, answers)
    expect(outcome).toMatchObject({ ok: true, macName: 'Mac mac-b', applied: true, spaces: 1, tabs: 2 })
    expect(a.spaces()).toEqual(['sa', 'sb'])
    expect(a.tabs()).toEqual(['ta1', 'ta2', SECRET_TAB, 'tb2'])
    // One patch, and it removes nothing; the question comes first, then the copy, then the write.
    expect(a.applied).toHaveLength(1)
    expect(a.applied[0]?.removals).toEqual([])
    expect(a.events).toEqual(['question', 'backup', 'apply'])
  })

  it('keeps what this Mac made since the last file, and removes only what the other Mac deleted since then (and says how many before it asks)', async () => {
    const { a, b } = apart()
    await mergeFromMacFile(a.ports, await b.writeTo('first.json'), hooks())
    // Meanwhile: A opens a tab of its own, B closes one of its own.
    clock += 60_000
    a.state = { ...a.state, tabs: [...a.state.tabs, { ...(a.state.tabs.find((tab) => tab.id === 'ta1') as SidebarState['tabs'][number]), id: 'ta3' }] }
    b.closeTab(SECRET_TAB)
    clock += 60_000
    const answers = hooks()
    const outcome = await mergeFromMacFile(a.ports, await b.writeTo('second.json'), answers)
    expect(outcome.ok).toBe(true)
    expect(a.tabs()).toEqual(['ta1', 'ta2', 'ta3', 'tb2'])
    expect(a.spaces()).toEqual(['sa', 'sb'])
    expect(answers.summaries).toHaveLength(1)
    expect(answers.summaries[0]).toMatchObject({ macName: 'Mac mac-b', removed: 1, tabs: 1 })
  })

  it('never reaches the state any other way than the patch of the synchronisation: neither module names the action that replaces the whole state', () => {
    for (const file of ['mac-sync-exchange.ts', 'shell/mac-sync-menu.ts']) {
      const code = readFileSync(join(__dirname, file), 'utf8')
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\/\*|\*)/.test(line))
        .join('\n')
      expect(code, file).not.toMatch(/state\/restore|backup\/restore|space\/import|import\/merge/)
    }
  })
})

describe('what is refused leaves everything as it was', () => {
  const untouched = (mac: Mac, before: SidebarState): void => {
    expect(mac.applied).toEqual([])
    expect(mac.state).toBe(before)
    expect(mac.events.filter((event) => event === 'apply' || event === 'backup')).toEqual([])
  }

  it('refuses a locked application and a locked space before the passphrase is asked', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    const before = a.state
    const ask = vi.fn(async () => PHRASE)
    a.appLocked = true
    expect(await mergeFromMacFile(a.ports, file, hooks({ askPassphrase: ask }))).toEqual({ ok: false, kind: 'app-locked' })
    a.appLocked = false
    a.locked.add('sa')
    const refused = await mergeFromMacFile(a.ports, file, hooks({ askPassphrase: ask }))
    expect(refused).toMatchObject({ ok: false, kind: 'refused' })
    expect((refused as { detail?: string }).detail).toContain('Déverrouillez')
    expect(ask).not.toHaveBeenCalled()
    untouched(a, before)
  })

  it('asks the lock again after the person said yes: a space locked while the question was open stops the merge before the copy', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    const before = a.state
    const outcome = await mergeFromMacFile(a.ports, file, hooks({ confirm: async () => (a.locked.add('sa'), true) }))
    expect(outcome).toMatchObject({ ok: false, kind: 'refused' })
    untouched(a, before)
  })

  it('writes nothing when the copy of the state cannot be made, and says why', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    const before = a.state
    a.backupFailure = 'disque plein'
    expect(await mergeFromMacFile(a.ports, file, hooks())).toEqual({ ok: false, kind: 'backup-failed', detail: 'disque plein' })
    expect(a.applied).toEqual([])
    expect(a.state).toBe(before)
    expect(a.ports.bases.get('mac-b', clock)).toBeNull()
    expect(a.ports.ledger.lastSeen('mac-b')).toBeNull()
  })

  it('writes and notes nothing when the person answers no: neither the copy, nor the base, nor the sequence of the file', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    const before = a.state
    expect(await mergeFromMacFile(a.ports, file, hooks({ confirm: async () => false }))).toEqual({ ok: false, kind: 'cancelled' })
    untouched(a, before)
    expect(a.ports.bases.get('mac-b', clock)).toBeNull()
    expect(a.ports.ledger.lastSeen('mac-b')).toBeNull()
    // The same file can still be merged afterwards.
    expect((await mergeFromMacFile(a.ports, file, hooks())).ok).toBe(true)
  })

  it('refuses a file older than the last one merged from that Mac, and a file this Mac wrote itself', async () => {
    const { a, b } = apart()
    const first = await b.writeTo('first.json')
    expect((await mergeFromMacFile(a.ports, first, hooks())).ok).toBe(true)
    expect(await mergeFromMacFile(a.ports, first, hooks())).toEqual({ ok: false, kind: 'stale-sequence' })
    expect(a.ports.ledger.lastSeen('mac-b')).toBe(1)
    const own = await a.writeTo('mine.json')
    expect(await mergeFromMacFile(a.ports, own, hooks())).toEqual({ ok: false, kind: 'own-file' })
  })

  it('reports a file that cannot be read with the reason of the system', async () => {
    const { a } = apart()
    const outcome = await mergeFromMacFile(a.ports, join(a.dir, 'absent.json'), hooks())
    expect(outcome).toMatchObject({ ok: false, kind: 'unreadable' })
    expect((outcome as { detail?: string }).detail).toContain('absent.json')
  })
})

describe('the passphrase', () => {
  it('is asked again after a wrong one, with the tries that are left, and opens the file at the right one', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    const asked: Array<[boolean, number]> = []
    const phrases = ['pas la bonne phrase', 'toujours pas la bonne', PHRASE]
    const outcome = await mergeFromMacFile(a.ports, file, hooks({ askPassphrase: async (wrong, left) => (asked.push([wrong, left]), phrases[asked.length - 1] ?? null) }))
    expect(outcome.ok).toBe(true)
    expect(asked).toEqual([[false, 5], [true, 4], [true, 3]])
  })

  it('gives up after five wrong ones, and neither the phrases nor the content of the file are in any line logged', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    const before = a.state
    let count = 0
    const outcome = await mergeFromMacFile(a.ports, file, hooks({ askPassphrase: async () => `mauvaise phrase numéro ${++count}` }))
    expect(outcome).toEqual({ ok: false, kind: 'too-many-tries' })
    expect(count).toBe(MAC_PASSPHRASE_TRIES)
    expect(a.state).toBe(before)
    expect(logged.join('\n')).not.toMatch(/mauvaise phrase|Maison de B/)
    expect(logged.join('\n')).not.toContain(SECRET_TAB)
  })

  it('stops when the person gives up, and refuses a file that is not right at the first try without asking again', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    expect(await mergeFromMacFile(a.ports, file, hooks({ askPassphrase: async () => null }))).toEqual({ ok: false, kind: 'cancelled' })
    const asked = vi.fn(async () => PHRASE)
    const other = join(a.dir, 'other.json')
    writeFileSync(other, '{"hello":1}')
    const outcome = await mergeFromMacFile(a.ports, other, hooks({ askPassphrase: asked }))
    expect(outcome).toEqual({ ok: false, kind: 'not-a-mac-file' })
    expect(asked).toHaveBeenCalledTimes(1)
  })
})

describe('writing the file for another Mac', () => {
  it('seals the spaces, folders, tabs and favorites, leaves a locked space out and names it as set aside, and numbers the files one after the other', async () => {
    const { b } = apart()
    b.locked.add('sb')
    const first = await b.writeTo('one.json')
    const read = await openMacSyncText(readFileSync(first, 'utf8'), PHRASE, { now: clock })
    expect(read).toMatchObject({ mac: { id: 'mac-b', name: 'Mac mac-b' }, sequence: 1, categories: [...MAC_FILE_CATEGORIES], withheld: ['sb'] })
    expect(Object.keys(read.snapshot.entities['space'] ?? {})).toEqual([])
    expect(Object.keys(read.snapshot.entities['tab'] ?? {})).toEqual([])
    // Not a word of the content is readable from outside.
    expect(readFileSync(first, 'utf8')).not.toMatch(/Maison de B|mac-b/)
    expect(readFileSync(first, 'utf8')).not.toContain(SECRET_TAB)
    b.locked.clear()
    const second = await b.writeTo('two.json')
    // This file holds the unlocked space and its tabs: none of it may be readable either.
    expect(readFileSync(second, 'utf8')).not.toMatch(/Maison de B|mac-b/)
    expect(readFileSync(second, 'utf8')).not.toContain(SECRET_TAB)
    const again = await openMacSyncText(readFileSync(second, 'utf8'), PHRASE, { now: clock })
    expect(again.sequence).toBe(2)
    expect(again.withheld).toEqual([])
    expect(Object.keys(again.snapshot.entities['space'] ?? {})).toEqual(['sb'])
  })

  it('refuses a short passphrase and a locked application without writing, and does not use up a number when the file cannot be written', async () => {
    const { b } = apart()
    const path = join(b.dir, 'never.json')
    expect(await writeForAnotherMac(b.ports, path, 'x'.repeat(MAC_SYNC_PASSPHRASE_MIN - 1))).toEqual({ ok: false, kind: 'weak-passphrase' })
    b.appLocked = true
    expect(await writeForAnotherMac(b.ports, path, PHRASE)).toEqual({ ok: false, kind: 'app-locked' })
    b.appLocked = false
    expect(existsSync(path)).toBe(false)
    await expect(writeForAnotherMac(b.ports, join(b.dir, 'no-such-folder', 'x.json'), PHRASE)).rejects.toThrow()
    expect(b.ports.ledger.nextSequence()).toBe(1)
  })
})

describe('what this Mac keeps for it', () => {
  it('says the merge is done but not followed when the sequence of the file cannot be noted, and logs it', async () => {
    const { a, b } = apart()
    const file = await b.writeTo('for-a.json')
    vi.spyOn(a.ports.ledger, 'recordSeen').mockImplementation(() => {
      throw new Error('disk full')
    })
    expect(await mergeFromMacFile(a.ports, file, hooks())).toEqual({ ok: false, kind: 'incomplete' })
    expect(a.spaces()).toEqual(['sa', 'sb'])
    expect(logged.join('\n')).toContain('the sequence of the file could not be noted')
  })

  it('remembers its identifier and its sequences between two launches, and starts afresh, saying so, from a ledger that is not one', () => {
    const dir = tempDir('lucium-mac-ledger-')
    const path = join(dir, 'mac-sync.json')
    const first = new MacSyncLedger(path, () => 'mac-first')
    first.recordWritten(4)
    first.recordSeen('mac-other', 7)
    const second = new MacSyncLedger(path, () => 'never-used')
    expect({ id: second.id, next: second.nextSequence(), seen: second.lastSeen('mac-other'), unseen: second.lastSeen('mac-none') }).toEqual({ id: 'mac-first', next: 5, seen: 7, unseen: null })
    const brokenPath = join(tempDir('lucium-mac-ledger-'), 'mac-sync.json')
    writeFileSync(brokenPath, '{"version":1,"id":"../../etc","sequence":-3,"seen":{}}')
    const fresh = new MacSyncLedger(brokenPath, () => 'mac-fresh')
    expect(fresh.id).toBe('mac-fresh')
    expect(fresh.nextSequence()).toBe(1)
    expect(logged.join('\n')).toContain('[mac-sync]')
  })

  it('refuses an identifier that is not a file name even when the rest of the ledger is right', () => {
    const path = join(tempDir('lucium-mac-ledger-'), 'mac-sync.json')
    writeFileSync(path, '{"version":1,"id":"../../etc","sequence":3,"seen":{}}')
    const fresh = new MacSyncLedger(path, () => 'mac-fresh')
    expect({ id: fresh.id, next: fresh.nextSequence() }).toEqual({ id: 'mac-fresh', next: 1 })
  })

  it('remembers at most 64 other Macs, forgetting the one seen first', () => {
    const ledger = new MacSyncLedger(join(tempDir('lucium-mac-ledger-'), 'mac-sync.json'), () => 'mac-self')
    for (let index = 0; index <= 64; index++) ledger.recordSeen(`mac-${index}`, index + 1)
    expect({ first: ledger.lastSeen('mac-0'), second: ledger.lastSeen('mac-1'), last: ledger.lastSeen('mac-64') }).toEqual({ first: null, second: 2, last: 65 })
  })
})
