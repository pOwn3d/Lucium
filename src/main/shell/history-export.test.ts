import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrowserWindow } from 'electron'
import type { HistoryEntry } from '@shared/model'

const dialogs = vi.hoisted(() => ({ showSaveDialog: vi.fn() }))
vi.mock('electron', () => ({ dialog: dialogs }))

import { HistoryStore, type HistoryVeil } from '../history'
import { exportableHistory } from '@shared/history-csv'
import { exportHistory, nothingToExportHistoryMessage, privateHistoryExportMessage } from './history-export'

let dir: string
const win = {} as BrowserWindow
const pages: HistoryEntry[] = [
  { url: 'https://a.example/', title: 'Page A', visitCount: 2, lastVisitAt: Date.UTC(2026, 11, 6, 9, 0, 0) },
  { url: 'https://b.example/?q=1,2', title: '=cmd|"/c calc"!A1', visitCount: 1, lastVisitAt: Date.UTC(2026, 11, 5, 9, 0, 0) }
]

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-history-export-'))
  dialogs.showSaveDialog.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('exportHistory', () => {
  it('writes the CSV to the file the user chose, and nowhere else', async () => {
    const chosen = join(dir, 'historique.csv')
    dialogs.showSaveDialog.mockResolvedValue({ canceled: false, filePath: chosen })
    const outcome = await exportHistory({ win, isPrivate: false, entries: () => pages })
    expect(outcome.path).toBe(chosen)
    expect(outcome.message).toContain(chosen)
    expect(readdirSync(dir)).toEqual(['historique.csv'])
    const text = readFileSync(chosen, 'utf8')
    expect(text).toBe(
      '﻿title,url,visit_count,last_visit\r\n' +
        'Page A,https://a.example/,2,2026-12-06T09:00:00.000Z\r\n' +
        '"\'=cmd|""/c calc""!A1","https://b.example/?q=1,2",1,2026-12-05T09:00:00.000Z\r\n'
    )
    expect(dialogs.showSaveDialog).toHaveBeenCalledWith(win, expect.objectContaining({ defaultPath: 'lucium-historique.csv', filters: [{ name: 'Fichier CSV', extensions: ['csv'] }] }))
  })

  it('refuses in a private window: no dialog, no history read, no file', async () => {
    const entries = vi.fn(() => pages)
    expect(await exportHistory({ win, isPrivate: true, entries })).toEqual({ path: null, message: privateHistoryExportMessage() })
    expect(entries).not.toHaveBeenCalled()
    expect(dialogs.showSaveDialog).not.toHaveBeenCalled()
    expect(readdirSync(dir)).toEqual([])
  })

  it('writes nothing, and says nothing, when the user gives up the dialog', async () => {
    dialogs.showSaveDialog.mockResolvedValue({ canceled: true })
    expect(await exportHistory({ win, isPrivate: false, entries: () => pages })).toEqual({ path: null, message: '' })
    dialogs.showSaveDialog.mockResolvedValue({ canceled: false, filePath: '' })
    expect(await exportHistory({ win, isPrivate: false, entries: () => pages })).toEqual({ path: null, message: '' })
    expect(readdirSync(dir)).toEqual([])
  })

  it('does not even ask where to save when the history is empty', async () => {
    expect(await exportHistory({ win, isPrivate: false, entries: () => [] })).toEqual({ path: null, message: nothingToExportHistoryMessage() })
    expect(dialogs.showSaveDialog).not.toHaveBeenCalled()
  })

  it('reports a file it cannot write, in the log with where, and to the user with the reason', async () => {
    const chosen = join(dir, 'absent', 'historique.csv')
    dialogs.showSaveDialog.mockResolvedValue({ canceled: false, filePath: chosen })
    const outcome = await exportHistory({ win, isPrivate: false, entries: () => pages })
    expect(outcome.path).toBeNull()
    expect(outcome.message).toMatch(/^Enregistrement impossible dans historique\.csv : /)
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining(chosen), expect.anything())
  })
})

describe('exportableHistory', () => {
  const lockedHistory = (veil: HistoryVeil): HistoryStore => {
    const store = new HistoryStore(join(dir, 'h.json'), { veil: () => veil })
    store.record('https://banque.example/compte', 'Mon compte bancaire', 1_700_000_000_000, 'work')
    store.record('https://news.example/', 'Actualités', 1_700_000_100_000, 'home')
    return store
  }

  it('leaves out the pages visited only in a locked space, and lists the rest from the most recent', () => {
    const urls = exportableHistory(lockedHistory({ all: false, spaces: new Set(['work']) })).map((entry) => entry.url)
    expect(urls).toEqual(['https://news.example/'])
  })

  it('lists every page when nothing is locked, and none while the whole application is', () => {
    expect(exportableHistory(lockedHistory({ all: false, spaces: new Set() })).map((entry) => entry.url)).toEqual(['https://news.example/', 'https://banque.example/compte'])
    expect(exportableHistory(lockedHistory({ all: true, spaces: new Set() }))).toEqual([])
  })
})
