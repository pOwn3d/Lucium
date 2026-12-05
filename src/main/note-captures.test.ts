// The captures of the notes on real files: their bounds, their removal with their note, and an export restored with the very same images.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NOTE_CAPTURES_TOTAL_MAX, parseNotesFile, type Note } from '@shared/notes'
import { createInitialState } from '@shared/sidebar'
import { frenchSpaces } from '@shared/french-typography'
import { EXPORT_FILE_MAX } from './export-crypto'
import { exportedCaptures, exportedNotes, exportText, finishRestore } from './export-file'
import { png } from './note-capture.test-support'
import { NotesFile, configureNotes } from './notes-store'
import { tempDir } from './temp-dir'
import { expectMode } from './windows.test-support'

let ids = 0
const make = () => new NotesFile(join(tempDir('lucium-captures-'), 'notes.json'), () => 1000, () => `n${++ids}`)
const folder = (file: NotesFile): string => join(file.path, '..', 'notes-captures')
const files = (file: NotesFile): string[] => (existsSync(folder(file)) ? readdirSync(folder(file)).sort() : [])
const state = createInitialState({ now: 1, newId: () => `s${++ids}` })

beforeEach(() => {
  ids = 0
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.restoreAllMocks()
})

/** The images of the captures of the notes of a file, in the order the notes name them. */
const images = (file: NotesFile): Array<string | undefined> => file.read().flatMap((n) => n.captures ?? []).map((id) => file.readCapture(id)?.toString('base64'))
/** The notes without what a restore renames. */
const bare = (notes: readonly Note[]) => notes.map(({ captures, captureSpaces, ...rest }) => ({ ...rest, captures: captures?.length, spaces: Object.values(captureSpaces ?? {}) }))

/** A note with two captures. */
function twoCaptures() {
  const file = make()
  file.create('Avec captures', { kind: 'site', host: 'example.com' })
  file.addCapture('n1', png(1280, 100), 'garde')
  file.addCapture('n1', png(640, 200))
  return file
}

function restoreInto(target: NotesFile, text: string) {
  const saved: unknown = JSON.parse(text)
  const notes = exportedNotes(saved)
  const applied = vi.fn()
  const done = finishRestore({ refusal: () => null, backUpState: () => null, notes: target, applyState: applied }, notes, exportedCaptures(saved, notes ?? []))
  return { done, applied }
}

describe('the captures of a note', () => {
  it('are files of their own, readable by the owner only, named by the note', () => {
    const file = twoCaptures()
    expect(file.read()[0]!.captures).toEqual(['n2', 'n3'])
    expect(files(file)).toEqual(['n2.png', 'n3.png'])
    expectMode(join(folder(file), 'n2.png'), 0o600)
  })

  it('go with their note when it is deleted', () => {
    const file = twoCaptures()
    file.update('n1', 'Revue', null)
    expect(file.read()[0]!.captures).toEqual(['n2', 'n3'])
    file.remove('n1')
    expect(files(file)).toEqual([])
  })

  it('are refused beyond the room all of them share, and what is not a PNG or too wide', () => {
    const file = make()
    for (let note = 0; note < 3; note++) file.create(`Note ${note}`, null)
    const [a, b, c] = file.read().map((note) => note.id) as [string, string, string]
    const heavy = png(800, 2 * 1024 * 1024)
    const fits = NOTE_CAPTURES_TOTAL_MAX / heavy.length
    for (let at = 0; at < fits; at++) expect(file.addCapture([a, b, c][Math.floor(at / 5)]!, heavy).ok).toBe(true)
    expect(file.addCapture(c, png(800))).toMatchObject({ ok: false, message: frenchSpaces('Les captures de vos notes atteignent 24 Mo : retirez-en pour en ajouter.') })
    expect(files(file)).toHaveLength(fits)
    const other = make()
    other.create('x', null)
    const id = other.read()[0]!.id
    for (const bytes of [Buffer.from('<html>'), png(1281)]) expect(other.addCapture(id, bytes).ok).toBe(false)
    expect(files(other)).toEqual([])
  })

  it('come back identical from an export restored on another machine', async () => {
    const file = twoCaptures()
    const { text } = await exportText(state, null, undefined, file.read(), file.capturesOf(file.read()))
    const target = make()
    const { done, applied } = restoreInto(target, text)
    expect(done).toEqual({ ok: true })
    expect(applied).toHaveBeenCalledOnce()
    expect(bare(target.read())).toEqual(bare(file.read()))
    expect(images(target)).toEqual(images(file))
    expect(files(target)).toHaveLength(2)
    // The space each was taken in follows the new id.
    const [first] = target.read()[0]!.captures!
    expect(target.read()[0]!.captureSpaces).toEqual({ [first!]: 'garde' })
  })

  it('go with the export the application writes, from the configured file', async () => {
    const file = twoCaptures()
    configureNotes(file.path)
    const { text } = await exportText(state, null)
    expect(Object.keys((JSON.parse(text) as { noteCaptures: Record<string, string> }).noteCaptures)).toEqual(['n2', 'n3'])
  })

  it('are said missing after a restore that could not bring them back, never passed over', async () => {
    const file = twoCaptures()
    rmSync(join(folder(file), 'n3.png'))
    const { text } = await exportText(state, null, undefined, file.read(), file.capturesOf(file.read()))
    const { done } = restoreInto(make(), text)
    expect(done).toEqual({ ok: true, warning: frenchSpaces('1 capture de note manque : sa note le signale.') })
  })

  it('leave out of a restore an image that is not a capture, or that no note names', () => {
    const notes = [{ id: 'a', text: 'x', createdAt: 1, updatedAt: 1, captures: ['bon', 'faux', 'lourd'] }]
    const images = exportedCaptures({ noteCaptures: { bon: png(10).toString('base64'), faux: Buffer.from('<svg/>').toString('base64'), lourd: png(10, 2 * 1024 * 1024 + 1).toString('base64'), '../x': png(10).toString('base64') } }, notes)
    expect([...images.keys()]).toEqual(['bon'])
  })
})

describe('the captures and a file chosen by hand', () => {
  it('take ids of this machine: two ids that differ by case stay two images, and an image already here is not written over', () => {
    const file = twoCaptures()
    const before = readFileSync(join(folder(file), 'n2.png'))
    const note = { id: 'f', text: 'x', createdAt: 1, updatedAt: 1, captures: ['Abc', 'abc', 'n2', 'CON'] }
    const given = new Map([['Abc', png(11)], ['abc', png(12)], ['n2', png(13)], ['CON', png(14)]])
    expect(file.restore([note], given)).toBeNull()
    const ids = file.read()[0]!.captures!
    for (const id of ids) expect(['Abc', 'abc', 'n2', 'n3', 'CON']).not.toContain(id)
    expect(images(file)).toEqual([png(11), png(12), png(13), png(14)].map((one) => one.toString('base64')))
    // Still named by the copy made before the restore.
    expect(readFileSync(join(folder(file), 'n2.png')).equals(before)).toBe(true)
  })

  it('leave no image behind once neither the notes nor their copies name it', () => {
    let day = 0
    const file = new NotesFile(join(tempDir('lucium-captures-'), 'notes.json'), () => Date.UTC(2026, 0, 1) + ++day * 86_400_000, () => `n${++ids}`)
    file.create('A', null)
    file.addCapture(file.read()[0]!.id, png(10))
    const [gone] = files(file)
    const other = [{ id: 'b', text: 'B', createdAt: 1, updatedAt: 1 }]
    expect(file.restore(other)).toBeNull()
    // The copy before the restore names it: kept.
    expect(files(file)).toEqual([gone])
    for (let again = 0; again < 4; again++) file.restore(other)
    expect(files(file)).toEqual([])
  })

  it('removes no image when a file kept beside the notes cannot be read', () => {
    const file = twoCaptures()
    mkdirSync(`${file.path}.corrupt-1`)
    writeFileSync(join(folder(file), 'orphan.png'), png(10))
    expect(file.restore([])).toBeNull()
    expect(files(file)).toContain('orphan.png')
  })
})

describe('the bounds of the captures', () => {
  it('removes only a capture the note holds', () => {
    const file = twoCaptures()
    file.create('Autre', null)
    const other = file.read()[0]!.id
    expect(file.removeCapture(other, 'n2').ok).toBe(false)
    expect(files(file)).toEqual(['n2.png', 'n3.png'])
  })

  it('reads no file over 2 MB, whatever put it there', () => {
    const file = twoCaptures()
    writeFileSync(join(folder(file), 'n2.png'), png(10, 2 * 1024 * 1024 + 1))
    expect(file.readCapture('n2')).toBeNull()
  })

  it('takes no more from a restore than all captures may weigh', () => {
    const heavy = png(10, 2 * 1024 * 1024).toString('base64')
    const all = Array.from({ length: 13 }, (_, i) => `c${i}`)
    const notes = [0, 5, 10].map((at) => ({ id: `n${at}`, text: 'x', createdAt: 1, updatedAt: 1, captures: all.slice(at, at + 5) }))
    expect(exportedCaptures({ noteCaptures: Object.fromEntries(all.map((id) => [id, heavy])) }, notes).size).toBe(12)
  })

  it('writes no export a restore would refuse to read', async () => {
    const notes = [{ id: 'a', text: 'x', createdAt: 1, updatedAt: 1 }]
    await expect(exportText(state, null, undefined, notes, { big: 'A'.repeat(EXPORT_FILE_MAX) })).rejects.toThrow(frenchSpaces('L’exportation dépasserait 64 Mo'))
  })

  it('keeps the space of a capture only for a capture the note holds', () => {
    for (const captureSpaces of [{ autre: 's1' }, { c1: '' }, 's1']) {
      expect(parseNotesFile(JSON.stringify({ version: 2, notes: [{ id: 'a', text: 'x', createdAt: 1, updatedAt: 1, captures: ['c1'], captureSpaces }] })).dropped, JSON.stringify(captureSpaces)).toBe(1)
    }
  })
})
