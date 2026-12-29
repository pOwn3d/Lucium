// @vitest-environment happy-dom
// The one welcome of a first launch (boards « firstlaunch » and « welcome »): step 1 imports, step 2 sets the look, step 3 says what is set.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ImportReport, ImportRequest, ImportSourceInfo } from '@shared/import-sources'
import { createInitialState } from '@shared/sidebar'
import { DISCOVER_REQUEST } from '@shared/discover'
import { defaultSettings } from '@shared/model'
import { button, choose, click, mount, settle, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, bridge: {} as Record<string, (...args: never[]) => unknown> }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./api', () => ({ api: () => holder.bridge, useSnapshot: () => holder.snapshot }))

import { FirstLaunchSheet } from './FirstLaunchSheet'
import { landmarkLines, todayWords } from './WindowLandmarks'

const SAFARI: ImportSourceInfo = { id: 'safari', name: 'Safari', blurb: '', categories: ['bookmarks'], profiles: [], found: true }
const OLD: ImportSourceInfo = { id: 'firefox', name: 'Firefox', blurb: '', categories: ['bookmarks', 'history'], profiles: [], found: true, lastUsed: 100 }
const RECENT: ImportSourceInfo = { id: 'chrome', name: 'Chrome', blurb: '', categories: ['bookmarks', 'history'], profiles: [{ id: 'Default', name: 'Personne 1' }], found: true, lastUsed: 200 }
const HTML: ImportSourceInfo = { id: 'html', name: 'Fichier de signets (HTML)', blurb: '', categories: ['bookmarks'], profiles: [], found: true }
const PREVIEW: ImportReport = { ok: true, message: 'Prêt.', bookmarks: 3, folders: 0, history: 0, skipped: 0, token: 'aaaaaaaa-bbbb' }
const DONE: ImportReport = { ok: true, message: '3 signets importés.', bookmarks: 3, folders: 0, history: 0, skipped: 0, undoToken: 'cccccccc-dddd' }

let mounted: Mounted | null = null
let sent: unknown[]
let previews: ImportRequest[]
let closed: number

beforeEach(() => {
  setLanguage('fr')
  sent = []
  previews = []
  closed = 0
  holder.snapshot = { state: createInitialState({ now: 1, newId: () => 'id' }), runtime: { tabs: {} }, extensions: [], platform: 'darwin' }
  holder.bridge = {
    importSources: () => Promise.resolve([SAFARI, OLD, RECENT, HTML]),
    firstLaunchPreview: (request: ImportRequest) => (previews.push(request), Promise.resolve(PREVIEW)),
    firstLaunchConfirm: () => Promise.resolve(DONE),
    dispatch: (action: unknown) => (sent.push(action), Promise.resolve()),
    openOverlay: (overlay: unknown) => void sent.push(overlay),
    closeOverlay: () => void closed++,
    defaultBrowser: () => Promise.resolve(false),
    setDefaultBrowser: () => (sent.push('default'), Promise.resolve('done'))
  } as never
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const open = async (): Promise<HTMLElement> => {
  mounted = mount(createElement(FirstLaunchSheet))
  await settle()
  return mounted.container
}
const press = async (root: HTMLElement, key: Parameters<typeof t>[0]) => {
  await click(button(root, t(key)))
  await settle()
}
const cards = (root: HTMLElement) => [...root.querySelectorAll('.fl-card')]
const names = (root: HTMLElement) => cards(root).map((card) => card.querySelector('.fl-card-name')!.firstChild!.textContent)
const chosen = (root: HTMLElement) => cards(root).filter((card) => card.classList.contains('chosen')).map((card) => card.querySelector('.fl-card-name')!.firstChild!.textContent)

describe('step 1: take over bookmarks and history', () => {
  it('lists the browser of macOS last, with the access it asks for, leaves out the sources that are a file, and says what each card brings', async () => {
    const root = await open()
    expect(names(root)).toEqual(['Firefox', 'Chrome', 'Safari', t('first-launch.commencer-vide')])
    expect(cards(root)[0]!.querySelector('.fl-card-note')!.textContent).toBe('Signets, historique')
    expect(cards(root)[2]!.querySelector('.fl-card-note')!.textContent).toBe(t('first-launch.safari-consequence'))
    expect(cards(root)[3]!.querySelector('.fl-card-note')!.textContent).toBe(t('first-launch.importer-plus-tard'))
    expect(root.textContent).toContain(t('first-launch.mots-de-passe-non-repris'))
  })

  it('chooses the browser used last, and says so on its card only', async () => {
    const root = await open()
    expect(chosen(root)).toEqual(['Chrome'])
    expect([...root.querySelectorAll('.fl-recent')].map((pill) => pill.closest('.fl-card')!.querySelector('.fl-card-name')!.firstChild!.textContent)).toEqual(['Chrome'])
  })

  it('never chooses the browser of macOS beforehand, even used last: its import asks for the full disk access', async () => {
    holder.bridge.importSources = () => Promise.resolve([{ ...SAFARI, lastUsed: 900 }, OLD, RECENT])
    const root = await open()
    expect(chosen(root)).toEqual(['Chrome'])
    expect(root.querySelector('.fl-recent')!.closest('.fl-card')!.textContent).toContain('Chrome')
  })

  it('imports at this step, with « Importer et continuer », and goes on to the look', async () => {
    const root = await open()
    expect(document.activeElement).toBe(button(root, t('first-launch.importer-et-continuer')))
    await press(root, 'first-launch.importer-et-continuer')
    expect(previews).toEqual([{ source: 'chrome', profile: 'Default', categories: ['bookmarks', 'history'] }])
    expect(root.querySelector('.fl-step')!.textContent).toBe(t('first-launch.etape-2-titre'))
  })

  it('stays on the step when the import fails, says why, and « Passer » still goes on', async () => {
    holder.bridge['firstLaunchPreview'] = () => Promise.resolve({ ok: false, message: 'Illisible.', bookmarks: 0, folders: 0, history: 0, skipped: 0, canPick: true })
    const root = await open()
    await press(root, 'first-launch.importer-et-continuer')
    expect(root.querySelector('[role="alert"]')!.textContent).toBe('Illisible.')
    expect(button(root, t('import-sheet.choisir-le-fichier'))).toBeTruthy()
    await press(root, 'first-launch.passer')
    expect(root.querySelector('.fl-step')!.textContent).toBe(t('first-launch.etape-2-titre'))
  })

  it('imports nothing with « Passer »', async () => {
    const root = await open()
    await press(root, 'first-launch.passer')
    expect(previews).toEqual([])
    expect(sent).toEqual([])
  })

  it('has no « Plus tard »: the sheet is closed by its close button, and nothing is recorded', async () => {
    const root = await open()
    expect([...root.querySelectorAll('button')].map((one) => one.textContent)).not.toContain('Plus tard')
    await click(root.querySelector<HTMLButtonElement>(`[aria-label="${t('first-launch.fermer')}"]`)!)
    expect(closed).toBe(1)
    expect(sent).toEqual([])
  })
})

describe('steps 2 and 3', () => {
  const toEnd = async (root: HTMLElement) => {
    await press(root, 'first-launch.importer-et-continuer')
    await click(button(root, t('menu.sombre')))
    await press(root, 'first-launch.suivant')
  }

  it('records the look when step 2 is left with « Suivant », and nothing with « Passer »', async () => {
    const root = await open()
    await toEnd(root)
    expect(sent).toEqual([{ type: 'settings/update', patch: { interfaceAppearance: 'dark' } }])
    expect(root.textContent).toContain(t('menu.sombre'))
    mounted!.unmount()
    sent = []
    const again = await open()
    await press(again, 'first-launch.passer')
    await click(button(again, t('menu.sombre')))
    await press(again, 'first-launch.passer')
    expect(sent).toEqual([])
  })

  it('sums up what was taken, with « Modifier » on each line, and ends with one main button « Commencer »', async () => {
    const root = await open()
    await toEnd(root)
    expect(root.querySelector('.fl-step')!.textContent).toBe(t('first-launch.etape-3-titre'))
    expect([...root.querySelectorAll('.fl-line .fl-line-name')].map((line) => line.textContent)).toEqual([t('first-launch.donnees-reprises'), t('first-launch.apparence'), t('first-launch.protection'), t('first-launch.onglets-inactifs'), t('settings.home-navigateur-par-defaut'), t('first-launch.mots-de-passe')])
    expect(root.querySelector('.fl-line')!.textContent).toContain(DONE.message)
    expect(button(root, t('import-sheet.annuler-l-import'))).toBeTruthy()
    expect(root.querySelectorAll('.lu-sheet-foot .lu-btn.primary')).toHaveLength(1)
    expect(root.querySelector('[data-line="default"] .lu-btn.primary')!.textContent).toBe(t('first-launch.definir'))
    await press(root, 'first-launch.c-est-pret')
    expect(closed).toBe(1)
  })

  it('says the idle tabs are archived, and lets the delay be changed there', async () => {
    const root = await open()
    await toEnd(root)
    expect(root.querySelector('[data-line="archive"]')!.textContent).toContain(t('first-launch.onglets-inactifs-archives'))
    await choose(root.querySelector('[data-line="archive"]')!, t('settings-profiles.archiver-les-onglets-apres'), 168)
    expect(sent).toContainEqual({ type: 'settings/update', patch: { autoArchiveHours: 168 } })
  })

  it('says at the last step what the synchronization does not carry', async () => {
    const root = await open()
    await toEnd(root)
    const line = root.querySelector('[data-line="sync"]')!.textContent
    expect(line).toBe(t('first-launch.synchro-limites'))
    for (const word of ['historique', 'mots de passe', 'cookies', 'sessions', 'signets', 'quatre au plus']) expect(line).toContain(word)
  })

  const dataLine = (root: HTMLElement) => root.querySelector('[data-line="data"] .lu-help')!.textContent
  const backToData = async (root: HTMLElement) => {
    await click(root.querySelector<HTMLButtonElement>('[data-line="data"] button')!)
    await settle()
  }
  const chooseFirefox = async (root: HTMLElement) => {
    await click(cards(root)[0]!.querySelector('input')!)
    await settle()
  }
  const passTwice = async (root: HTMLElement) => {
    await press(root, 'first-launch.passer')
    await press(root, 'first-launch.passer')
  }

  it('names the browser that was imported, not the card chosen afterwards', async () => {
    const root = await open()
    await toEnd(root)
    await backToData(root)
    await chooseFirefox(root)
    await passTwice(root)
    expect(dataLine(root)).toBe(`${DONE.message} · Chrome`)
  })

  it('still says what was imported when a later import fails', async () => {
    const root = await open()
    await toEnd(root)
    await backToData(root)
    holder.bridge['firstLaunchPreview'] = () => Promise.resolve({ ok: false, message: 'Illisible.', bookmarks: 0, folders: 0, history: 0, skipped: 0 })
    await chooseFirefox(root)
    await press(root, 'first-launch.importer-et-continuer')
    await passTwice(root)
    expect(dataLine(root)).toBe(`${DONE.message} · Chrome`)
  })

  it('names no browser once the import is taken back, and the earlier one when only the latest is', async () => {
    holder.bridge['importUndo'] = () => Promise.resolve({ ok: true, message: 'Import annulé.', bookmarks: 3, folders: 0, history: 0, skipped: 0 })
    const root = await open()
    await toEnd(root)
    await press(root, 'import-sheet.annuler-l-import')
    expect(dataLine(root)).toBe(t('first-launch.resume-sans-import'))
    mounted!.unmount()
    const again = await open()
    await toEnd(again)
    await backToData(again)
    await chooseFirefox(again)
    await press(again, 'first-launch.importer-et-continuer')
    await press(again, 'first-launch.suivant')
    expect(dataLine(again)).toBe(`${DONE.message} · Firefox`)
    await press(again, 'import-sheet.annuler-l-import')
    expect(dataLine(again)).toBe(`${DONE.message} · Chrome`)
  })

  it('keeps naming the browser when taking the import back fails', async () => {
    holder.bridge['importUndo'] = () => Promise.resolve({ ok: false, message: 'Trop tard.', bookmarks: 0, folders: 0, history: 0, skipped: 0 })
    const root = await open()
    await toEnd(root)
    await press(root, 'import-sheet.annuler-l-import')
    expect(dataLine(root)).toBe(`${DONE.message} · Chrome`)
  })

  it('keeps the three protection switches behind « Modifier », and applies each at once', async () => {
    const root = await open()
    await toEnd(root)
    expect(root.querySelectorAll('[role="switch"]')).toHaveLength(0)
    await click(root.querySelector<HTMLButtonElement>('[data-line="protection"] button')!)
    const switches = [...root.querySelectorAll<HTMLButtonElement>('[role="switch"]')]
    expect(switches.map((one) => one.getAttribute('aria-label'))).toEqual([t('first-launch.etape-3-blocker'), t('settings.bloquer-les-bannieres-de-cookies'), t('page-text.retrouver-une-page')])
    sent = []
    await click(switches[1]!)
    await settle()
    expect(sent).toEqual([{ type: 'settings/update', patch: { blockCookieBanners: false } }])
  })

  it('offers to make Lucium the default browser, and « Découvrir »', async () => {
    const root = await open()
    await toEnd(root)
    await press(root, 'first-launch.definir')
    expect(sent).toContain('default')
    await press(root, 'first-launch.decouvrir-reperes')
    await press(root, 'discover.lien-bienvenue')
    expect(sent).toContain(DISCOVER_REQUEST)
  })

  it('turns the vault on, then opens its panel, for a CSV file of passwords', async () => {
    const root = await open()
    await toEnd(root)
    sent = []
    await press(root, 'first-launch.importer-csv')
    expect(sent).toEqual([{ type: 'settings/update', patch: { passwordManager: true } }, { panel: 'passwords' }])
  })

  it('says so, and opens nothing, when the vault could not be turned on', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = await open()
    await toEnd(root)
    sent = []
    holder.bridge.dispatch = () => Promise.reject(new Error('refused'))
    await press(root, 'first-launch.importer-csv')
    expect(root.querySelector('[role="alert"]')!.textContent).toBe(t('first-launch.choix-non-enregistres'))
    expect(sent).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('shows the four landmarks in the same sheet, and gives the step back as it was', async () => {
    const root = await open()
    await toEnd(root)
    await press(root, 'first-launch.decouvrir-reperes')
    expect([...root.querySelectorAll('.wl-lines .wl-name')].map((name) => name.firstChild!.textContent)).toEqual([t('landmarks.epingles'), t('landmarks.aujourdhui'), t('landmarks.espaces'), t('landmarks.barre')])
    expect(root.querySelectorAll('.wl-window .wl-number')).toHaveLength(4)
    await press(root, 'import-sheet.retour')
    expect(root.querySelector('.fl-step')!.textContent).toBe(t('first-launch.etape-3-titre'))
    expect(dataLine(root)).toContain(DONE.message)
  })
})

describe('the words of the landmarks', () => {
  it('follow the delay of the archive: hours, days, never', () => {
    expect(todayWords(12)).toBe(t('landmarks.aujourdhui-heures', { count: 12 }))
    expect(todayWords(168)).toBe(t('landmarks.aujourdhui-jours', { count: 7 }))
    expect(todayWords(0)).toBe(t('landmarks.aujourdhui-jamais'))
  })

  it('name the keys the person has, and no key once it was taken away', () => {
    const [, , spaces, bar] = landmarkLines(defaultSettings(), 'darwin')
    expect(bar!.key).toBe('⌘L')
    expect(spaces!.text).toContain('⌥⌘')
    const [, , without, moved] = landmarkLines({ ...defaultSettings(), keyBindings: { openLocation: 'CmdOrCtrl+Shift+K', nextSpace: '' } }, 'darwin')
    expect(moved!.key).toBe('⇧⌘K')
    expect(without!.text).toBe(t('landmarks.espaces-texte-sans-touche'))
  })
})
