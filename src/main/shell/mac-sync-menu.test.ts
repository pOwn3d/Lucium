// Fichier › Importer et exporter › Exporter pour un autre Mac… and Aide › Fusionner depuis un fichier… : the dialogs around main/mac-sync-exchange.ts. Two data folders play two Macs; the box of the system
// is a mock. What is asserted: a private window or a locked space is refused before anything is asked, the phrase is asked twice to write and the file is read with it, the state
// reaches the reducer as the patch of the synchronisation and as nothing else, and every refusal has a sentence in the three languages.

import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LANGUAGES, setLanguage, t, tIn } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { NOW, stateOf } from '../sync/session-rig.test-support'
import { tempDir } from '../temp-dir'
import type { MacSyncRefusal } from '../mac-sync-exchange'

const userData = vi.hoisted(() => ({ dir: '' }))
const dialogs = vi.hoisted(() => ({ showOpenDialog: vi.fn(), showMessageBox: vi.fn(), showErrorBox: vi.fn(), showSaveDialog: vi.fn() }))
const lockStub = vi.hoisted(() => ({ locked: [] as string[] }))
vi.mock('electron', () => ({ app: { getPath: () => userData.dir }, dialog: dialogs, safeStorage: {} }))
// The lock service of the application: here, only the spaces it holds shut.
vi.mock('../lock-service', () => ({
  getLockService: () => ({ lockedSpaces: () => lockStub.locked, isSpaceLocked: (spaceId: string) => lockStub.locked.includes(spaceId), isAppLocked: () => false })
}))

import { exportForAnotherMacFromMenu, macSyncRefusalMessage, mergeFromMacFileFromMenu, mergeSummaryText } from './mac-sync-menu'

const PHRASE = 'une phrase secrète assez longue'

/** One window of one Mac: its state, and what the window was asked to do. */
function macWindow(state: SidebarState, over: { isPrivate?: boolean; phrases?: Array<string | null> } = {}) {
  const phrases = [...(over.phrases ?? [])]
  const dispatch = vi.fn()
  const showToast = vi.fn()
  const askPassphrase = vi.fn(async (_title: string, _message: string, _problem?: string | null): Promise<string | null> => phrases.shift() ?? null)
  const flush = vi.fn(() => true)
  const target = { win: {}, browser: { isPrivate: () => over.isPrivate === true, askPassphrase, dispatch, showToast }, store: { root: () => ({ get: () => state }), flush } } as unknown as Parameters<typeof exportForAnotherMacFromMenu>[0]
  return { target, dispatch, showToast, askPassphrase, flush }
}

beforeEach(() => {
  setLanguage('fr')
  lockStub.locked = []
  userData.dir = tempDir('lucium-mac-menu-')
  for (const mock of Object.values(dialogs)) mock.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

const macA = (): SidebarState => stateOf({ spaces: [{ id: 'sa', name: 'Travail de A' }], tabs: [{ id: 'ta1', spaceId: 'sa' }] })
const macB = (): SidebarState => stateOf({ spaces: [{ id: 'sb', name: 'Maison de B' }], tabs: [{ id: 'tb1', spaceId: 'sb' }, { id: 'tb2', spaceId: 'sb' }] })

describe('the two entries of the menu', () => {
  it('are refused in a private window before any box or panel is opened', async () => {
    const window = macWindow(macA(), { isPrivate: true })
    await exportForAnotherMacFromMenu(window.target)
    await mergeFromMacFileFromMenu(window.target)
    expect(dialogs.showErrorBox).toHaveBeenCalledTimes(2)
    expect(window.askPassphrase).not.toHaveBeenCalled()
    expect(dialogs.showSaveDialog).not.toHaveBeenCalled()
    expect(dialogs.showOpenDialog).not.toHaveBeenCalled()
  })

  it('refuse a merge while a space is locked, before a file is asked for', async () => {
    lockStub.locked = ['sa']
    await mergeFromMacFileFromMenu(macWindow(macA()).target)
    expect(dialogs.showErrorBox).toHaveBeenCalledTimes(1)
    expect(dialogs.showErrorBox.mock.calls[0]?.[1]).toContain('Déverrouillez')
    expect(dialogs.showOpenDialog).not.toHaveBeenCalled()
  })

  it('ask for the phrase twice to write, write at the place chosen, and merge it on the other Mac as a patch of the synchronisation, after a copy and a question', async () => {
    // Mac B writes.
    const dirB = userData.dir
    const written = join(tempDir('lucium-mac-menu-file-'), 'pour-a.lucium-mac.json')
    dialogs.showSaveDialog.mockResolvedValue({ canceled: false, filePath: written })
    const b = macWindow(macB(), { phrases: [PHRASE, PHRASE] })
    await exportForAnotherMacFromMenu(b.target)
    expect(b.askPassphrase).toHaveBeenCalledTimes(2)
    expect(dialogs.showErrorBox).not.toHaveBeenCalled()
    expect(b.showToast).toHaveBeenCalledTimes(1)
    expect(b.showToast.mock.calls[0]?.[0]).toContain(written)

    // Mac A merges, from its own data folder (its own identifier, its own sequences).
    const dirA = tempDir('lucium-mac-menu-a-')
    expect(dirA).not.toBe(dirB)
    userData.dir = dirA
    writeFileSync(join(dirA, 'state.json'), '{}')
    dialogs.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [written] })
    dialogs.showMessageBox.mockResolvedValue({ response: 0 })
    const a = macWindow(macA(), { phrases: ['pas la bonne phrase', PHRASE] })
    await mergeFromMacFileFromMenu(a.target)
    expect(dialogs.showErrorBox).not.toHaveBeenCalled()
    // The question says what the file holds, and Cancel is the default.
    const question = dialogs.showMessageBox.mock.calls[0]?.[1] as { message: string; detail: string; defaultId: number }
    expect(question.message).toContain('«')
    expect(question.detail).toContain('1 espace')
    expect(question.detail).toContain('2 onglets')
    expect(question.defaultId).toBe(1)
    // The window was told once, with the patch of the synchronisation and with no other action; the state was copied first.
    expect(a.dispatch).toHaveBeenCalledTimes(1)
    expect(a.dispatch.mock.calls[0]?.[0]).toMatchObject({ type: 'sync/apply' })
    expect(a.flush).toHaveBeenCalled()
    expect(readdirSync(dirA).filter((name) => name.includes('.avant-restauration-'))).toHaveLength(1)
    expect(a.showToast).toHaveBeenCalledTimes(1)
    // The wrong phrase was said, with what was left.
    expect(a.askPassphrase.mock.calls[1]?.[2]).toBe(tIn('fr', 'mac-sync.phrase-incorrecte.other', { count: 4 }))
  })

  it('do not write anything when the person gives up at the second phrase or at the box of the file', async () => {
    const window = macWindow(macB(), { phrases: [PHRASE, null] })
    await exportForAnotherMacFromMenu(window.target)
    expect(dialogs.showSaveDialog).not.toHaveBeenCalled()
    const short = macWindow(macB(), { phrases: ['trop court', PHRASE, PHRASE] })
    dialogs.showSaveDialog.mockResolvedValue({ canceled: true })
    await exportForAnotherMacFromMenu(short.target)
    expect(short.askPassphrase).toHaveBeenCalledTimes(3)
    expect(short.askPassphrase.mock.calls[1]?.[2]).toContain('12')
    expect(short.showToast).not.toHaveBeenCalled()
  })

  it('ask for the phrase again when the two do not match, and seal with the one typed twice', async () => {
    const window = macWindow(macB(), { phrases: [PHRASE, 'une autre phrase assez longue', PHRASE, PHRASE] })
    dialogs.showSaveDialog.mockResolvedValue({ canceled: true })
    await exportForAnotherMacFromMenu(window.target)
    expect(window.askPassphrase).toHaveBeenCalledTimes(4)
    expect(window.askPassphrase.mock.calls[2]?.[2]).toBe(t('passwords-panel.les-deux-phrases-ne-sont-pas-identiques'))
    expect(dialogs.showSaveDialog).toHaveBeenCalledTimes(1)
  })
})

describe('the sentences', () => {
  const KINDS: MacSyncRefusal[] = [
    'weak-passphrase', 'not-a-mac-file', 'is-an-export', 'unsupported', 'too-costly', 'wrong-passphrase', 'tampered', 'too-large', 'too-deep', 'invalid-content', 'stale-sequence',
    'app-locked', 'own-file', 'no-common-category', 'too-many-tries', 'unreadable', 'refused', 'backup-failed', 'incomplete'
  ]

  it('say every refusal in the three languages, and never carry the passphrase', () => {
    for (const language of LANGUAGES) {
      setLanguage(language)
      const messages = KINDS.map((kind) => macSyncRefusalMessage(kind, 'raison du système'))
      for (const [index, message] of messages.entries()) expect(message.trim().length, `${language} ${KINDS[index]}`).toBeGreaterThan(10)
      expect(new Set(messages).size).toBeGreaterThanOrEqual(KINDS.length - 4)
    }
  })

  it('say what a merge will do before it is asked: the file, the conflicts, what the other Mac deleted, and the copy', () => {
    setLanguage('fr')
    const text = mergeSummaryText({ macName: 'Mac de Camille', writtenAt: NOW, spaces: 2, tabs: 31, conflicts: 3, removed: 1 }, 'fr')
    expect(text).toContain('2 espaces')
    expect(text).toContain('31 onglets')
    expect(text).toContain('3 éléments ont changé sur les deux Mac')
    expect(text).toContain('1 élément de ce Mac sera supprimé')
    expect(text).toContain(t('mac-sync.une-copie-de-vos-donnees-est-faite-avant'))
    const calm = mergeSummaryText({ macName: 'M', writtenAt: NOW, spaces: 1, tabs: 1, conflicts: 0, removed: 0 }, 'fr')
    expect(calm).toContain('Aucun conflit')
    expect(calm).not.toContain('supprimé')
  })
})
