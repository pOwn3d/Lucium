// The captures of the notes on real files: their bounds, their removal with their note, and an export restored with the very same images.

import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NOTE_CAPTURES_TOTAL_MAX } from '@shared/notes'
import { createInitialState } from '@shared/sidebar'
import { frenchSpaces } from '@shared/french-typography'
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

/** A note with two captures. */
function twoCaptures() {
  const file = make()
  file.create('Avec captures', { kind: 'site', host: 'example.com' })
  file.addCapture('n1', png(1280, 100))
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
    expect(target.read()).toEqual(file.read())
    expect(files(target)).toEqual(['n2.png', 'n3.png'])
    for (const name of files(file)) expect(readFileSync(join(folder(target), name)).equals(readFileSync(join(folder(file), name)))).toBe(true)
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
