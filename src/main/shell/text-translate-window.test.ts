import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { answers } from '@shared/translate-text'
import { TextTranslateWindow, fieldSelection, parseTextWindowMemory, type TextWindow } from './text-translate-window'

function setup(memory?: string, lock: { app: boolean; spaces: string[] } = { app: false, spaces: [] }) {
  const memoryPath = join(mkdtempSync(join(tmpdir(), 'lucium-text-')), 'window.json')
  if (memory !== undefined) writeFileSync(memoryPath, memory)
  const events = { closed: () => {}, pinned: [] as boolean[], created: [] as object[], reloaded: 0, closedByUs: 0 }
  const trusted = new Set<number>()
  const fake: TextWindow = {
    webContentsId: 7,
    isDestroyed: () => false,
    focus: () => {},
    show: () => {},
    close: () => void events.closedByUs++,
    bounds: () => ({ x: 1, y: 2, width: 700, height: 400 }),
    setPinned: (on) => events.pinned.push(on),
    onClosed: (run) => (events.closed = run),
    onReady: (run) => run(),
    reload: () => void events.reloaded++
  }
  const window = new TextTranslateWindow({
    trusted,
    memoryPath,
    workAreas: () => [{ x: 0, y: 0, width: 1440, height: 900 }],
    locked: (spaceId) => lock.app || (spaceId !== null && lock.spaces.includes(spaceId)),
    create: (bounds) => (events.created.push(bounds), fake)
  })
  return { window, events, trusted, memoryPath }
}

describe('the window « Traduire du texte… »', () => {
  it('is one, trusted while it is open only, and comes back where it was left, pinned if it was', () => {
    const { window, events, trusted, memoryPath } = setup('{"bounds":{"x":10,"y":20,"width":100,"height":100},"pinned":true}')
    window.open()
    window.open()
    expect(events.created).toEqual([{ x: 10, y: 20, width: 560, height: 320 }])
    expect(events.pinned).toEqual([true])
    expect(events.reloaded).toBe(1)
    expect([...trusted]).toEqual([7])
    expect(window.pin(7, false)).toBe(true)
    expect(JSON.parse(readFileSync(memoryPath, 'utf8'))).toEqual({ bounds: { x: 1, y: 2, width: 700, height: 400 }, pinned: false })
    events.closed()
    expect([...trusted]).toEqual([])
  })

  it('gives the selected text once, to itself only', () => {
    const { window } = setup()
    window.open('Hello', null)
    expect(window.context(99, 'fr')).toBeNull()
    expect(window.context(7, 'fr')).toEqual({ source: 'Hello', canReplace: false, target: 'fr', pinned: false })
    expect(window.context(7, 'fr')).toMatchObject({ source: '' })
    expect(window.pin(99, true)).toBe(false)
  })

  it('replaces the selection of a field only for itself, only while the field is the one it was opened from, and closes then', async () => {
    const written: string[] = []
    let selected = 'Hello'
    let url = 'https://exemple.org/a'
    const field = fieldSelection('Hello', { url: () => url, run: async () => selected, replace: (text) => written.push(text) })
    const { window, events } = setup()
    window.open('Hello', field)
    expect(window.context(7, 'fr')).toMatchObject({ canReplace: true })
    expect((await window.replace(99, 'Bonjour')).ok).toBe(false)
    selected = 'other'
    expect((await window.replace(7, 'Bonjour')).ok).toBe(false)
    selected = 'Hello'
    url = 'https://exemple.org/b'
    expect((await window.replace(7, 'Bonjour')).ok).toBe(false)
    expect(written).toEqual([])
    url = 'https://exemple.org/a'
    expect(await window.replace(7, 'Bonjour')).toEqual({ ok: true })
    expect(written).toEqual(['Bonjour'])
    expect(events.closedByUs).toBe(1)
  })

  it('never replaces a selection longer than what it translates, and says it was cut', async () => {
    const written: string[] = []
    const long = 'a'.repeat(5001)
    const { window } = setup()
    window.open(long, fieldSelection(long, { url: () => 'u', run: async () => long, replace: (text) => written.push(text) }))
    expect(window.context(7, 'fr')).toMatchObject({ source: 'a'.repeat(5000), canReplace: false, truncated: true })
    expect((await window.replace(7, 'b')).ok).toBe(false)
    expect(written).toEqual([])
  })

  it('says it could not replace when the page fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { window } = setup()
    window.open('a', fieldSelection('a', { url: () => 'u', run: async () => Promise.reject(new Error('gone')), replace: () => {} }))
    expect((await window.replace(7, 'b')).ok).toBe(false)
  })

  it('closes under the lock of the application, or of the space its text came from, and opens with no text then', () => {
    for (const locks of [(lock: { app: boolean; spaces: string[] }) => (lock.app = true), (lock: { app: boolean; spaces: string[] }) => lock.spaces.push('work')]) {
      const lock = { app: false, spaces: [] as string[] }
      const { window, events } = setup(undefined, lock)
      window.open('secret', null, false, 'work')
      window.closeLocked()
      expect(events.closedByUs).toBe(0)
      locks(lock)
      window.closeLocked()
      expect(events.closedByUs).toBe(1)
      // What it held is gone at once, not only once the system says the window closed.
      expect(window.context(7, 'fr')).toMatchObject({ source: '', canReplace: false })
      events.closed()
      window.open('secret', null, false, 'work')
      expect(events.created).toHaveLength(1)
    }
  })

  it('stays open when another space than the one of its text is locked', () => {
    const lock = { app: false, spaces: [] as string[] }
    const { window, events } = setup(undefined, lock)
    window.open('mine', null, false, 'home')
    lock.spaces.push('work')
    window.closeLocked()
    expect(events.closedByUs).toBe(0)
  })

  it('reads nothing but four numbers and the pin from its file', () => {
    expect(parseTextWindowMemory(null)).toEqual({ bounds: null, pinned: false })
    expect(parseTextWindowMemory({ bounds: { x: 1, y: 2, width: '3', height: 4 }, pinned: 'yes' })).toEqual({ bounds: null, pinned: false })
  })
})

describe('the translation on screen', () => {
  it('is that of what is typed only while neither the text nor a language changed', () => {
    const asked = { text: 'a', from: 'en', to: 'fr' }
    expect(answers(asked, { ...asked })).toBe(true)
    for (const changed of [{ text: 'ab' }, { from: 'de' }, { to: 'es' }]) expect(answers(asked, { ...asked, ...changed })).toBe(false)
    expect(answers(null, asked)).toBe(false)
  })
})
