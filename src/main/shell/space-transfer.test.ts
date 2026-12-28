// The boxes of « Exporter cet espace… » and « Importer un espace… », in their order, over a fake Electron: what each answer leads to, and what is written.

import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const dialog = vi.hoisted(() => ({
  showMessageBox: vi.fn(),
  showSaveDialog: vi.fn(),
  showOpenDialog: vi.fn(),
  showErrorBox: vi.fn()
}))
const lock = vi.hoisted(() => ({ spaces: [] as string[] }))
vi.mock('electron', () => ({ dialog, app: { getPath: () => tmpdir() } }))
vi.mock('../lock-service', () => ({ getLockService: () => ({ lockedSpaces: () => lock.spaces }) }))

import { setLanguage, t } from '@shared/i18n'
import { createInitialState, reduce, type Ctx } from '@shared/sidebar'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { exportSpace, importSpace } from './space-transfer'

const ctx: Ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
let state = createInitialState(ctx)
state = reduce(state, { type: 'space/create', name: 'Travail', emoji: '💼', hue: 200 }, ctx)
const work = state.activeSpaceId
state = reduce(state, { type: 'tab/open', url: 'https://a.example/', spaceId: work }, ctx)

const folder = mkdtempSync(join(tmpdir(), 'lucium-space-transfer-'))

const setup = () => {
  const dispatch = vi.fn()
  const toast = vi.fn()
  const askPassphrase = vi.fn()
  const browser = { dispatch, showToast: toast, askPassphrase, isPrivate: () => false } as unknown as Browser
  const store = { root: () => ({ get: () => state }), get: () => state } as unknown as StateStore
  return { dispatch, toast, askPassphrase, browser, store }
}

beforeEach(() => {
  for (const fn of Object.values(dialog)) fn.mockReset()
  lock.spaces = []
  setLanguage('fr')
})

describe('exporting a space', () => {
  it('asks one question in one sheet (sealed or not, the phrase), then where to write, and writes a sealed file only the user reads', async () => {
    const { browser, store, askPassphrase, toast } = setup()
    const path = join(folder, 'sealed.json')
    askPassphrase.mockResolvedValue('une phrase assez longue')
    dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: path })
    await exportSpace(browser, store, {} as never, work)
    // One panel, not a native box then two panels: the last argument says it is the sheet of the export (§ 12.3).
    expect(askPassphrase).toHaveBeenCalledTimes(1)
    expect(askPassphrase).toHaveBeenCalledWith(t('space-transfer.exporter-l-espace-name', { name: 'Travail' }), t('space-transfer.le-fichier-garde-les-onglets-et-les-dossiers'), null, true)
    expect(dialog.showMessageBox).not.toHaveBeenCalled()
    expect(readFileSync(path, 'utf8')).not.toContain('a.example')
    expect(toast).toHaveBeenCalledTimes(1)
    expect(dialog.showErrorBox).not.toHaveBeenCalled()
  })

  it('writes the plain file when the sheet answers with no phrase (« Sans chiffrement »)', async () => {
    const { browser, store, askPassphrase } = setup()
    const path = join(folder, 'plain.json')
    askPassphrase.mockResolvedValue('')
    dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: path })
    await exportSpace(browser, store, {} as never, work)
    expect(askPassphrase).toHaveBeenCalledTimes(1)
    expect(readFileSync(path, 'utf8')).toContain('https://a.example/')
  })

  it('stops at « Annuler », at a file name not given, and at a phrase that is too short: nothing is written', async () => {
    const first = setup()
    first.askPassphrase.mockResolvedValue(null)
    await exportSpace(first.browser, first.store, {} as never, work)
    expect(dialog.showSaveDialog).not.toHaveBeenCalled()

    const second = setup()
    second.askPassphrase.mockResolvedValue('')
    dialog.showSaveDialog.mockResolvedValue({ canceled: true })
    await exportSpace(second.browser, second.store, {} as never, work)
    expect(second.toast).not.toHaveBeenCalled()

    // The sheet keeps its button off for a short phrase; a short one that arrives all the same is refused, with the reason, before any file name is asked.
    dialog.showSaveDialog.mockClear()
    const third = setup()
    third.askPassphrase.mockResolvedValue('courte')
    await exportSpace(third.browser, third.store, {} as never, work)
    expect(dialog.showSaveDialog).not.toHaveBeenCalled()
    expect(dialog.showErrorBox).toHaveBeenCalledWith(t('space-transfer.exportation-impossible'), expect.stringContaining('12'))
  })

  it('refuses a locked space before any box is shown, and says why', async () => {
    const { browser, store, askPassphrase } = setup()
    lock.spaces = [work]
    await exportSpace(browser, store, {} as never, work)
    expect(askPassphrase).not.toHaveBeenCalled()
    expect(dialog.showSaveDialog).not.toHaveBeenCalled()
    expect(dialog.showErrorBox).toHaveBeenCalledWith(t('space-transfer.exportation-impossible'), t('lock.deverrouillez-l-espace-d-abord'))
  })
})

describe('importing a space', () => {
  it('does nothing when the file box is cancelled', async () => {
    const { browser, store, dispatch } = setup()
    dialog.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })
    await importSpace(browser, store, {} as never)
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('tells why a file that is not a space cannot be imported', async () => {
    const { browser, store, dispatch } = setup()
    const path = join(folder, 'other.json')
    writeFileSync(path, '{"hello":1}')
    dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] })
    await importSpace(browser, store, {} as never)
    expect(dialog.showErrorBox).toHaveBeenCalledWith(t('space-transfer.importation-impossible'), expect.any(String))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('reads back a file it wrote, and dispatches the space once', async () => {
    const out = setup()
    const path = join(folder, 'roundtrip.json')
    out.askPassphrase.mockResolvedValue('')
    dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: path })
    await exportSpace(out.browser, out.store, {} as never, work)

    const { browser, store, dispatch } = setup()
    dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] })
    await importSpace(browser, store, {} as never)
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch.mock.calls[0]![0]).toMatchObject({ type: 'space/import', aside: { space: { name: 'Travail' } } })
  })
})
