// The copies of the icons on the disk (site-icon-store.ts), against real files.

import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isLeftOut } from '@shared/profile-copy'
import { SITE_ICONS_FOLDER, SiteIconStore, type SavedIcon, type SiteIconStoreLimits } from './site-icon-store'

let root = ''
let warnings: string[] = []
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lucium-icon-store-'))
  warnings = []
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const store = (over: { shown?: (address: string) => boolean; now?: () => number; limits?: Partial<SiteIconStoreLimits> } = {}) =>
  new SiteIconStore({ storageOf: (id) => (id === 'memory' ? null : join(root, id)), shown: () => true, warn: (line) => void warnings.push(line), now: () => 1000, ...over })
const icon = (host: string, over: Partial<SavedIcon> = {}): SavedIcon => ({ address: `https://${host}/i.png?u=42`, pageHost: host, savedAt: 1000, bytes: Uint8Array.from([1, 10, 2]), ...over })
const folder = (id = 'travail') => join(root, id, SITE_ICONS_FOLDER)
const files = (id?: string): string[] => (existsSync(folder(id)) ? readdirSync(folder(id)) : [])

describe('a copy on the disk', () => {
  it('comes back whole, for its own address and profile only', async () => {
    const icons = store()
    await icons.write('travail', icon('a.example'))
    const back = await icons.read('travail', 'https://a.example/i.png?u=42')
    expect(back).toMatchObject({ pageHost: 'a.example', savedAt: 1000 })
    expect([...back!.bytes]).toEqual([1, 10, 2])
    expect(await icons.read('travail', 'https://a.example/i.png')).toBeNull()
    expect(await icons.read('perso', 'https://a.example/i.png?u=42')).toBeNull()
    // No name of a file says the site.
    expect(files().every((name) => /^[0-9a-f]{64}\.icon$/.test(name))).toBe(true)
    expect(warnings).toEqual([])
  })

  it('is written nowhere for a session that lives in memory', async () => {
    const icons = store()
    await icons.write('memory', icon('a.example'))
    await icons.erase('memory')
    expect(await icons.read('memory', 'https://a.example/i.png?u=42')).toBeNull()
    expect(readdirSync(root)).toEqual([])
  })

  it('is not used when the file is damaged, is another one or is too big, and the log says so without the address', async () => {
    const icons = store()
    await icons.write('travail', icon('a.example'))
    const path = join(folder(), files()[0]!)
    const whole = readFileSync(path)
    for (const bad of ['', 'no line', '{"version":1}\nxx', '[]\n', Buffer.from(whole.toString('latin1').replace('a.example/i', 'b.example/i'), 'latin1'), Buffer.concat([whole, Buffer.alloc(400_000)])]) {
      warnings = []
      writeFileSync(path, bad)
      expect(await icons.read('travail', 'https://a.example/i.png?u=42')).toBeNull()
      expect(warnings).toHaveLength(1)
      expect(warnings[0]).not.toContain('example')
    }
  })

  it('that cannot be written is said in the log, and the next one is written all the same', async () => {
    const icons = store()
    mkdirSync(join(root, 'travail'))
    writeFileSync(folder(), 'a file where the folder goes')
    await icons.write('travail', icon('a.example'))
    expect(warnings).toEqual([expect.stringContaining('could not be written')])
    await icons.write('perso', icon('a.example'))
    expect(files('perso')).toHaveLength(1)
  })

  it('is not taken by the copy of the profile made before an update', () => {
    expect(isLeftOut(SITE_ICONS_FOLDER)).toBe(true)
  })
})

describe('the erasure', () => {
  it('takes the icons of a site, wherever the picture came from, and a file that says nothing; the others stay', async () => {
    const icons = store()
    await icons.write('travail', icon('a.example'))
    await icons.write('travail', icon('cdn.example', { pageHost: 'a.example' }))
    await icons.write('travail', icon('b.example'))
    writeFileSync(join(folder(), 'left.tmp'), 'x')
    await icons.erase('travail', (host) => host === 'a.example')
    expect(files()).toHaveLength(1)
    expect(await icons.read('travail', 'https://b.example/i.png?u=42')).not.toBeNull()
  })

  it('takes everything of the profile, a copy still being written included, and nothing of another', async () => {
    const icons = store()
    await icons.write('perso', icon('a.example'))
    const writing = icons.write('travail', icon('a.example'))
    await icons.erase('travail')
    await writing
    expect([files(), files('perso').length]).toEqual([[], 1])
  })

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('fails when a copy stays: nobody says « erased »', async () => {
    const icons = store()
    await icons.write('travail', icon('a.example'))
    chmodSync(folder(), 0o500)
    try {
      await expect(icons.erase('travail', () => true)).rejects.toThrow()
      await expect(icons.erase('travail')).rejects.toThrow()
    } finally {
      chmodSync(folder(), 0o700)
    }
  })
})

describe('what is kept', () => {
  it('is not an icon nothing shows any more, once it is old', async () => {
    const day = 86_400_000
    const before = store({ now: () => day })
    await before.write('travail', icon('closed.example', { savedAt: day }))
    await before.write('travail', icon('open.example', { savedAt: day }))
    await before.write('travail', icon('recent.example', { savedAt: 6 * day }))
    const next = store({ now: () => 9 * day, shown: (address) => address.includes('open.example') })
    await next.write('travail', icon('new.example', { savedAt: 9 * day }))
    const left = await Promise.all(['closed', 'open', 'recent', 'new'].map(async (name) => (await next.read('travail', `https://${name}.example/i.png?u=42`)) !== null))
    expect(left).toEqual([false, true, true, true])
  })

  it('is bounded in number and in bytes: the oldest go', async () => {
    for (const limits of [{ files: 2 }, { bytes: 250 }]) {
      const first = store()
      for (const n of [1, 2, 3]) await first.write('travail', icon(`s${n}.example`, { savedAt: n }))
      await store({ limits }).write('travail', icon('s4.example', { savedAt: 4 }))
      expect(files().length).toBe(2)
      expect(await first.read('travail', 'https://s4.example/i.png?u=42')).not.toBeNull()
      await first.erase('travail')
    }
  })
})
