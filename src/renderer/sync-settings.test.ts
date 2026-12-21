// @vitest-environment happy-dom
// The page « Synchronisation » of the Settings (SyncSettings.tsx) in the window mounted in a document: the row on the page of the files, the subpage, what each control
// asks of the main process, the sheet that adds an iPhone, the question of the pairing, the countdowns that move, and what leaving the page does (it closes the window).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import type { FolderView, SyncReply, SyncRequest, SyncStatus } from '@shared/sync-ipc'
import { MAC_SYNC_PASSPHRASE_MIN } from '../main/mac-sync-file'
import { FOLDER_PASSPHRASE_MIN } from './MacFolderSettings'
import { button, click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { SettingsView } from './SettingsWindow'
import { countdown } from './SyncSettings'

let mounted: Mounted | null = null

const OFF: SyncStatus = { firewall: 'none', available: true, enabled: false, categories: { structure: true, settings: false, archive: false, todayTabs: false }, listening: false, pairing: null, confirm: null, devices: [], identityReplaced: false, justPaired: null, lastExchange: null, closedShown: null, problem: null }
const ON: SyncStatus = { ...OFF, enabled: true }

const snapshot = (): UiSnapshot => ({ state: createInitialState({ now: 1, newId: () => 'id' }), extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' }) as unknown as UiSnapshot

/** A bridge whose `sync` answers `status()` and keeps what it was asked. */
function bridge(status: () => SyncStatus, reply: (request: SyncRequest) => SyncReply | null = () => null) {
  const requests: SyncRequest[] = []
  const sync = vi.fn(async (request: SyncRequest): Promise<SyncReply> => {
    requests.push(request)
    return reply(request) ?? { ok: true, status: status() }
  })
  installBridge({ sync })
  return { requests, sync, kinds: () => requests.map((r) => r.kind) }
}

/** The text of a page with the spaces of French typography (no-break, narrow) as plain spaces. */
const textOf = (page: Element): string => (page.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ')

async function openPage(hash: string): Promise<HTMLElement> {
  location.hash = hash
  // The window hears the change of address after a task; with the timers faked the task is run by hand.
  if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0)
  else await new Promise((resolve) => setTimeout(resolve, 0))
  mounted = mount(createElement(SettingsView, { snapshot: snapshot(), initialQuery: '' }))
  await settle()
  return mounted.container
}

beforeEach(() => void setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('countdown', () => {
  it('writes minutes and seconds, rounding up, and never below zero', () => {
    expect(countdown(600_000)).toBe('10:00')
    expect(countdown(520_000)).toBe('8:40')
    expect(countdown(59_001)).toBe('1:00')
    expect(countdown(1)).toBe('0:01')
    expect(countdown(0)).toBe('0:00')
    expect(countdown(-5000)).toBe('0:00')
  })
})

describe('the row on the page of the files', () => {
  it('says the state of the synchronisation, asked once, and asks nothing else', async () => {
    const b = bridge(() => OFF)
    const page = await openPage('#files')
    const entry = page.querySelector('main [data-subpage-entry="sync"]')
    expect(entry?.querySelector('.pref-label')?.textContent).toBe('Synchronisation')
    expect(entry?.querySelector('.subpage-state')?.textContent).toBe('Désactivée')
    expect(b.kinds()).toEqual(['status'])
    expect(b.kinds()).not.toContain('open-window')
  })

  it('does not poll, and does not close anything: the row only reads the state once', async () => {
    vi.useFakeTimers()
    const b = bridge(() => OFF)
    await openPage('#files')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(b.kinds()).toEqual(['status'])
  })

  it('counts the devices and says when this Mac is listening for them', async () => {
    bridge(() => ({ ...ON, devices: [{ id: 'a', name: 'iPhone', platform: 'ios', pairedAt: 1, lastSessionAt: null }], listening: true }))
    const page = await openPage('#files')
    expect(page.querySelector('main [data-subpage-entry="sync"] .subpage-state')?.textContent).toBe('1 appareil · à l’écoute')
  })

  it('says it is off by default, in English too', async () => {
    setLanguage('en')
    bridge(() => OFF)
    const page = await openPage('#files')
    expect(page.querySelector('main [data-subpage-entry="sync"] .subpage-state')?.textContent).toBe('Off')
  })
})

describe('the subpage', () => {
  it('opens at its address, with its way back and its line, and shows the switch OFF and nothing else', async () => {
    bridge(() => OFF)
    const page = await openPage('#files/sync')
    expect(page.querySelector('main #pane-heading')?.textContent).toBe('Synchronisation')
    expect(page.querySelector('main .subpage-head .settings-blurb')?.textContent).toBe(t('settings.sub-sync-intro'))
    const switchRow = [...page.querySelectorAll('main input[type="checkbox"]')]
    expect(switchRow).toHaveLength(1)
    expect((switchRow[0] as HTMLInputElement).checked).toBe(false)
    // Off: no listening line, no category, no device, no way to add one.
    expect(page.textContent).not.toContain(t('sync.listening-title'))
    expect(page.textContent).not.toContain(t('sync.add-button'))
  })

  it('turns the synchronisation on when the switch is clicked, and asks nothing else of it', async () => {
    let current = OFF
    const b = bridge(() => current, (request) => (request.kind === 'enable' ? { ok: true, status: (current = ON) } : null))
    const page = await openPage('#files/sync')
    await click(page.querySelector('main input[type="checkbox"]')!)
    expect(b.requests).toContainEqual({ kind: 'enable', on: true })
    expect(b.kinds().filter((kind) => kind !== 'status')).toEqual(['enable'])
    expect(page.textContent).toContain(t('sync.listening-title'))
  })

  it('cannot be turned on when the system cannot seal a key, and says why', async () => {
    bridge(() => ({ ...OFF, available: false }))
    const page = await openPage('#files/sync')
    expect(page.textContent).toContain(t('sync.unavailable'))
    expect((page.querySelector('main input[type="checkbox"]') as HTMLInputElement).disabled).toBe(true)
  })

  it('says the identity was replaced', async () => {
    bridge(() => ({ ...ON, identityReplaced: true }))
    const page = await openPage('#files/sync')
    expect(page.textContent).toContain(t('sync.identity-replaced'))
  })

  it('shows the four categories, the first ticked only, and sends the one that is clicked', async () => {
    const b = bridge(() => ON)
    const page = await openPage('#files/sync')
    const boxes = [...page.querySelectorAll<HTMLInputElement>('main input[type="checkbox"]')].slice(1)
    expect(boxes.map((box) => box.checked)).toEqual([true, false, false, false])
    // A help longer than the line is cut after its first sentence and the rest goes behind the « i » (SPEC § 22, answer 7; helpOf in settings-parts.tsx):
    // the row draws the first sentence in its line.
    const hint = t('sync.category-todaytabs-hint')
    expect(page.textContent).toContain(hint.split(/(?<=[.!?…])\s+/u)[0])
    expect(page.textContent).toContain(t('sync.categories-never'))
    await click(boxes[2]!)
    expect(b.requests).toContainEqual({ kind: 'category', category: 'archive', on: true })
    await click(boxes[3]!)
    expect(b.requests).toContainEqual({ kind: 'category', category: 'todayTabs', on: true })
  })

  it('does not let « Onglets d’Aujourd’hui » be ticked without « Espaces et dossiers »: the row is greyed and says why', async () => {
    const b = bridge(() => ({ ...ON, categories: { ...ON.categories, structure: false, todayTabs: true } }))
    const page = await openPage('#files/sync')
    const box = [...page.querySelectorAll<HTMLInputElement>('main input[type="checkbox"]')].slice(1)[3]!
    // Even a ticked value left over is not drawn ticked: what the page shows is what goes.
    expect(box.disabled).toBe(true)
    expect(box.checked).toBe(false)
    expect(page.textContent).toContain(t('sync.category-todaytabs-needs'))
    await click(box)
    expect(b.requests.filter((request) => request.kind === 'category')).toEqual([])
  })

  it('does not let « Onglets archivés » be ticked without « Espaces et dossiers » either, and says why in its own words (card 516)', async () => {
    const b = bridge(() => ({ ...ON, categories: { ...ON.categories, structure: false, archive: true } }))
    const page = await openPage('#files/sync')
    const box = [...page.querySelectorAll<HTMLInputElement>('main input[type="checkbox"]')].slice(1)[2]!
    expect(box.disabled).toBe(true)
    expect(box.checked).toBe(false)
    expect(page.textContent).toContain(t('sync.category-archive-needs'))
    await click(box)
    expect(b.requests.filter((request) => request.kind === 'category')).toEqual([])
  })

  it('offers the box « Partager aussi les onglets d’Aujourd’hui » at the pairing, unticked, and sends it only when ticked', async () => {
    const b = bridge(() => ({ ...ON, confirm: { name: 'iPhone de Camille', code: 'ABC234', address: '192.168.1.40', waiting: false, remainingMs: 42_000 } }))
    const page = await openPage('#files/sync')
    const share = page.querySelector<HTMLInputElement>('.sync-confirm-share input')
    expect(share?.checked).toBe(false)
    expect(page.textContent).toContain(t('sync.confirm-share-today'))
    await click(button(page, 'Autoriser'))
    expect(b.requests.filter((request) => request.kind === 'answer')).toEqual([{ kind: 'answer', allow: true }])
    await click(share!)
    await click(button(page, 'Autoriser'))
    expect(b.requests.filter((request) => request.kind === 'answer').at(-1)).toEqual({ kind: 'answer', allow: true, shareToday: true })
  })

  it('offers the box unticked again at the next question', async () => {
    vi.useFakeTimers()
    let confirm: SyncStatus['confirm'] = { name: 'iPhone', code: 'ABC234', address: '', waiting: false, remainingMs: 42_000 }
    bridge(() => ({ ...ON, confirm }))
    const page = await openPage('#files/sync')
    await click(page.querySelector<HTMLInputElement>('.sync-confirm-share input')!)
    expect(page.querySelector<HTMLInputElement>('.sync-confirm-share input')?.checked).toBe(true)
    confirm = null
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(page.querySelector('.sync-confirm-share')).toBeNull()
    confirm = { name: 'iPhone', code: 'ABC234', address: '', waiting: false, remainingMs: 42_000 }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(page.querySelector<HTMLInputElement>('.sync-confirm-share input')?.checked).toBe(false)
  })

  it('does not offer the pairing box on a page that waits for the iPhone, and greys it without the structure', async () => {
    bridge(() => ({ ...ON, categories: { ...ON.categories, structure: false }, confirm: { name: 'iPhone', code: 'ABC234', address: '', waiting: false, remainingMs: 42_000 } }))
    const page = await openPage('#files/sync')
    expect(page.querySelector<HTMLInputElement>('.sync-confirm-share input')?.disabled).toBe(true)
  })

  it('counts the Today tabs of the last exchange and says the ones left out by the limit', async () => {
    bridge(() => ({ ...ON, categories: { ...ON.categories, todayTabs: true }, lastExchange: { at: 1, ok: true, code: null, todayTabsReceived: 3, todayTabsUnshared: 37 } }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain(t('sync.last-title'))
    expect(textOf(page)).toContain('3 onglets d’Aujourd’hui reçus.')
    expect(textOf(page)).toContain('Onglets d’Aujourd’hui non partagés : 37 (limite : 200).')
  })

  it('says nothing about the Today tabs received while the category is unticked', async () => {
    bridge(() => ({ ...ON, lastExchange: { at: 1, ok: true, code: null, todayTabsReceived: 3, todayTabsUnshared: 37 } }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).not.toContain('onglets d’Aujourd’hui reçus')
    expect(textOf(page)).not.toContain('non partagés')
  })

  it('says « Fermé sur l’iPhone » when the other device closed the tab that was shown', async () => {
    bridge(() => ({ ...ON, closedShown: { at: 5 } }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain(t('sync.closed-shown').replace(/[\u00a0\u202f]/g, ' '))
  })

  it('says the Mac waits for the iPhone on the local network while it listens, and has no button to open, prolong or close anything', async () => {
    const b = bridge(() => ({ ...ON, listening: true, devices: [{ id: 'iphone-1', name: 'iPhone de Camille', platform: 'ios', pairedAt: 1_790_000_000_000, lastSessionAt: null }] }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain(t('sync.listening-on'))
    expect(page.textContent).toContain(t('sync.listening-hint'))
    for (const key of ['sync.listening-off', 'sync.listening-failed'] as const) expect(page.textContent).not.toContain(t(key))
    expect(b.kinds().every((kind) => kind === 'status')).toBe(true)
  })

  it('says no port is open when no iPhone is paired, and that the Mac should be listening when one is paired and it is not', async () => {
    bridge(() => ({ ...ON, listening: false }))
    expect((await openPage('#files/sync')).textContent).toContain(t('sync.listening-off'))
    // One page at a time: a page left mounted would go on asking, under the next test's bridge.
    mounted?.unmount()
    mounted = null
    bridge(() => ({ ...ON, listening: false, devices: [{ id: 'iphone-1', name: 'iPhone de Camille', platform: 'ios', pairedAt: 1_790_000_000_000, lastSessionAt: null }] }))
    expect((await openPage('#files/sync')).textContent).toContain(t('sync.listening-failed'))
  })

  it('says in one sentence that no cookie, session, password or automatic sign-in to a website is ever synchronized', async () => {
    bridge(() => ON)
    const page = await openPage('#files/sync')
    const sentence = t('sync.categories-never')
    expect(page.textContent).toContain(sentence)
    for (const word of ['mots de passe', 'cookies', 'sessions', 'connexions automatiques']) expect(sentence).toContain(word)
  })

  it('lists the devices with their dates, forgets one when asked, and adds an iPhone', async () => {
    const b = bridge(() => ({ ...ON, devices: [{ id: 'iphone-1', name: 'iPhone de Camille', platform: 'ios', pairedAt: 1_790_000_000_000, lastSessionAt: null }] }))
    const page = await openPage('#files/sync')
    expect(page.textContent).toContain('iPhone de Camille')
    expect(page.textContent).toContain(t('sync.device-never'))
    await click(page.querySelector('button[aria-label="Oublier iPhone de Camille"]')!)
    expect(b.requests).toContainEqual({ kind: 'forget', id: 'iphone-1' })
    await click(button(page, t('sync.add-button')))
    expect(b.requests).toContainEqual({ kind: 'pair-start' })
  })

  it('says there is no device when there is none', async () => {
    bridge(() => ON)
    const page = await openPage('#files/sync')
    expect(page.textContent).toContain(t('sync.devices-none'))
  })

  it('shows the sheet that adds an iPhone: the QR drawn, the address, the code, the countdown; it closes by its button', async () => {
    const b = bridge(() => ({ ...ON, listening: true, pairing: { qr: 'lucium-sync:1/' + 'A'.repeat(43) + '/' + 'B'.repeat(22) + '/49213/192.168.1.20', code: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', address: 'mac.local:49213', remainingMs: 95_000 } }))
    const page = await openPage('#files/sync')
    const drawing = page.querySelector('svg.sync-qr')
    expect(drawing?.getAttribute('aria-label')).toBe(t('sync.add-qr-label'))
    expect(drawing?.querySelector('path')?.getAttribute('d')?.length).toBeGreaterThan(100)
    expect(page.textContent).toContain('mac.local:49213')
    expect(page.textContent).toContain('ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z')
    expect(textOf(page)).toContain('Ce code expire dans 1:35.')
    await click(button(page, t('sync.add-close')))
    expect(b.requests).toContainEqual({ kind: 'pair-close' })
  })

  it('asks the person, by name, with the code to compare and where the request comes from, and sends Autoriser or Refuser', async () => {
    const b = bridge(() => ({ ...ON, confirm: { name: 'iPhone de Camille', code: 'ABC234', address: '192.168.1.40', waiting: false, remainingMs: 42_000 } }))
    const page = await openPage('#files/sync')
    const box = page.querySelector('[role="alertdialog"]')
    expect((box?.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ')).toContain('Un iPhone nommé « iPhone de Camille » demande à s’appairer')
    expect(box?.textContent).toContain('0:42')
    expect(box?.querySelector('.sync-code')?.textContent).toBe('ABC234')
    expect(box?.textContent).toContain('192.168.1.40')
    await click(button(page, 'Autoriser'))
    await click(button(page, 'Refuser'))
    expect(b.requests).toContainEqual({ kind: 'answer', allow: true })
    expect(b.requests).toContainEqual({ kind: 'answer', allow: false })
  })

  it('keeps the code on screen while the iPhone is asked, and offers only « Annuler » then', async () => {
    const b = bridge(() => ({ ...ON, confirm: { name: 'iPhone de Camille', code: 'ABC234', address: '', waiting: true, remainingMs: 30_000 } }))
    const page = await openPage('#files/sync')
    const box = page.querySelector('[role="alertdialog"]')
    expect(box?.querySelector('.sync-code')?.textContent).toBe('ABC234')
    expect(box?.textContent).toContain(t('sync.confirm-waiting-title'))
    expect(box?.textContent).not.toContain('Demande venue de l’adresse')
    expect([...page.querySelectorAll('button')].some((one) => one.textContent === 'Autoriser')).toBe(false)
    await click(button(page, t('sync.confirm-cancel')))
    expect(b.requests).toContainEqual({ kind: 'answer', allow: false })
  })

  it('shows the sentence of a refusal, and keeps the state it came with', async () => {
    bridge(() => ON, (request) => (request.kind === 'pair-start' ? { ok: false, message: t('sync.error.port'), status: ON } : null))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.add-button')))
    expect(page.querySelector('[role="alert"]')?.textContent).toBe(t('sync.error.port'))
    expect(page.textContent).toContain(t('sync.add-button'))
  })

  it('says the iPhone that has just been paired', async () => {
    bridge(() => ({ ...ON, justPaired: 'iPhone de Camille' }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain('iPhone de Camille est maintenant appairé.')
  })

  it('says so, and logs it, when the main process does not answer', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    installBridge({ sync: vi.fn(async () => Promise.reject(new Error('the channel is gone'))) })
    const page = await openPage('#files/sync')
    expect(page.querySelector('[role="alert"]')?.textContent).toBe(t('sync.error.internal'))
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[sync]'), expect.anything())
  })
})

describe('the page and time', () => {
  it('reads the state again every second while it is on screen, and the countdown of the pairing moves', async () => {
    vi.useFakeTimers()
    let remaining = 95_000
    const sheet = (): SyncStatus => ({ ...ON, listening: true, pairing: { qr: 'lucium-sync:1/' + 'A'.repeat(43) + '/' + 'B'.repeat(22) + '/49213/192.168.1.20', code: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', address: 'mac.local:49213', remainingMs: remaining } })
    const b = bridge(sheet)
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain('Ce code expire dans 1:35.')
    const before = b.kinds().filter((kind) => kind === 'status').length
    remaining = 94_000
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(b.kinds().filter((kind) => kind === 'status').length).toBe(before + 1)
    expect(textOf(page)).toContain('Ce code expire dans 1:34.')
  })

  it('tells the main process the page was left, by its way back (the sheet of a pairing goes with it)', async () => {
    const b = bridge(() => ON)
    const page = await openPage('#files/sync')
    expect(b.kinds()).not.toContain('leave')
    await act(async () => {
      page.querySelector<HTMLButtonElement>('main .subpage-back')!.click()
    })
    // The page hears the change of address after a task, and lands after a frame.
    await settle(() => new Promise((resolve) => setTimeout(resolve, 0)))
    await settle(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))))
    expect(b.kinds()).toContain('leave')
    expect(location.hash).toBe('#files')
  })

  it('stops asking once the page is left', async () => {
    vi.useFakeTimers()
    const b = bridge(() => ON)
    await openPage('#files/sync')
    mounted!.unmount()
    mounted = null
    const asked = b.kinds().filter((kind) => kind === 'status').length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(b.kinds().filter((kind) => kind === 'status').length).toBe(asked)
  })

  it('logs it when the main process cannot be told that the page was left', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    installBridge({ sync: vi.fn(async (request: SyncRequest) => (request.kind === 'leave' ? Promise.reject(new Error('the channel is gone')) : { ok: true, status: ON })) })
    await openPage('#files/sync')
    mounted!.unmount()
    mounted = null
    await settle()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('leaving the page could not be told'), expect.anything())
  })

  it('tells the main process the page was left when the whole Settings page is unmounted', async () => {
    const b = bridge(() => ON)
    await openPage('#files/sync')
    mounted!.unmount()
    mounted = null
    expect(b.kinds()).toContain('leave')
  })
})

describe('between the Macs, through a folder', () => {
  const view = (over: Partial<FolderView> = {}, state: Partial<FolderView['status']> = {}): FolderView => ({
    enabled: false,
    path: null,
    hasPassphrase: false,
    hasCode: false,
    codeLockedMs: null,
    ownFile: null,
    status: { state: 'off', read: 0, unreadable: 0, notDownloaded: 0, oldVersions: 0, files: [], wrote: false, at: null, ...state },
    lastConflicts: null,
    ...over
  })
  const folderBridge = (folder: () => FolderView) => bridge(() => OFF, () => ({ ok: true, status: OFF, folder: folder() }))
  const boxes = (page: Element) => [...page.querySelectorAll<HTMLInputElement>('main input[type="checkbox"]')]
  const type = async (input: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const field = (page: Element, name: string) => page.querySelector<HTMLInputElement>(`main input[data-folder="${name}"]`)

  it('is off by default: its switch, what is written and what never is, and nothing else', async () => {
    const b = folderBridge(() => view())
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain(textOf({ textContent: t('sync.folder-disclosure') } as Element))
    const on = page.querySelector<HTMLInputElement>(`main input[aria-label="${t('sync.folder-switch-label')}"]`)!
    expect(on.checked).toBe(false)
    expect(page.textContent).not.toContain(t('sync.folder-choose'))
    expect(field(page, 'passphrase')).toBeNull()
    await click(on)
    expect(b.requests).toContainEqual({ kind: 'folder-enable', on: true })
  })

  it('asks for the folder by the dialog of the system: the page names no path', async () => {
    const b = folderBridge(() => view({ enabled: true }, { state: 'no-folder' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-choose')))
    expect(b.requests).toContainEqual({ kind: 'folder-choose' })
    expect(field(page, 'passphrase')).toBeNull()
  })

  it('sends the phrase once to join, twice to start a group, and keeps none of it in the page', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/Volumes/Disk' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    const sent = () => b.requests.filter((request) => request.kind === 'folder-passphrase')
    await type(field(page, 'passphrase')!, 'short')
    await click(button(page, t('sync.folder-passphrase-use')))
    expect(sent()).toEqual([])
    await type(field(page, 'passphrase')!, 'a phrase long enough')
    await click(button(page, t('sync.folder-passphrase-use')))
    expect(sent()).toEqual([{ kind: 'folder-passphrase', passphrase: 'a phrase long enough', confirmation: null }])
    expect(field(page, 'passphrase')!.value).toBe('')
    await click(boxes(page).find((box) => box.closest('.pref-row')?.textContent?.includes(t('sync.folder-first-label')))!)
    await type(field(page, 'passphrase')!, 'a phrase long enough')
    await type(field(page, 'confirmation')!, 'a phrase long enouhg')
    await click(button(page, t('sync.folder-passphrase-use')))
    expect(sent()).toHaveLength(1)
    await type(field(page, 'confirmation')!, 'a phrase long enough')
    await click(button(page, t('sync.folder-passphrase-use')))
    expect(sent()[1]).toEqual({ kind: 'folder-passphrase', passphrase: 'a phrase long enough', confirmation: 'a phrase long enough' })
    expect(field(page, 'confirmation')!.value).toBe('')
  })

  it('shows the code the main process drew, copies it on request, and drops it from the page when hidden', async () => {
    let held = false
    const code = 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z'
    const b = bridge(() => OFF, (request) => {
      if (request.kind === 'folder-code-new') held = true
      return request.kind === 'folder-code-new' || request.kind === 'folder-code-rotate' ? { ok: true, status: OFF, folder: view({ enabled: true, path: '/d', hasPassphrase: held, hasCode: held }), code } : { ok: true, status: OFF, folder: view({ enabled: true, path: '/d', hasPassphrase: held, hasCode: held }) }
    })
    const written: string[] = []
    installBridge({ sync: b.sync, writeClipboardText: async (text: string) => (written.push(text), true) })
    const page = await openPage('#files/sync')
    expect(page.querySelector('[data-folder="code-shown"]')).toBeNull()
    await click(button(page, t('sync.folder-code-new')))
    expect(b.requests).toContainEqual({ kind: 'folder-code-new' })
    expect(page.querySelector('[data-folder="code-shown"]')?.textContent).toBe(code)
    await click(button(page, t('sync.folder-code-copy')))
    expect(written).toEqual([code])
    // The new group holds a code: it can be changed, and there is nothing to type to join.
    expect(field(page, 'code')).toBeNull()
    await click(button(page, t('sync.folder-code-rotate')))
    expect(b.requests).toContainEqual({ kind: 'folder-code-rotate' })
    // Hidden on request: the page keeps nothing of it.
    await click(button(page, t('sync.folder-code-hide')))
    expect(page.querySelector('[data-folder="code-shown"]')).toBeNull()
    expect(page.textContent).not.toContain(code)
  })

  it('sends the pasted code once to join and wipes the field at once; a text that is empty is not sent', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/Volumes/Disk' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
    await type(field(page, 'code')!, 'abcde fghij klmno pqrst uvwxy z')
    await click(button(page, t('sync.folder-code-join-button')))
    expect(b.requests.filter((request) => request.kind === 'folder-code-join')).toEqual([{ kind: 'folder-code-join', code: 'abcde fghij klmno pqrst uvwxy z' }])
    expect(field(page, 'code')!.value).toBe('')
    expect(field(page, 'code')!.type).toBe('password')
  })

  it('lists the Macs read with their state and file, their name isolated from the text around it', async () => {
    const files: FolderView['status']['files'] = [
      { id: 'b', state: 'read', name: 'Portable\u202e', sequence: 9, writtenAt: 1 },
      { id: 'c', state: 'wrong-passphrase' }
    ]
    folderBridge(() => view({ enabled: true, path: '/Volumes/Disk', hasPassphrase: true, ownFile: 'lucium-sync-a.json', lastConflicts: { count: 2, at: 1 } }, { state: 'ok', at: 1, files }))
    const page = await openPage('#files/sync')
    expect(page.querySelector('main bdi.sync-device-name')?.textContent).toBe('Portable\u202e')
    expect(page.textContent).toContain('lucium-sync-b.json')
    expect(page.textContent).toContain(t('sync.folder-file-wrong-passphrase'))
    expect(page.textContent).toContain('lucium-sync-a.json')
    expect(page.textContent).toContain('2 éléments')
    expect(field(page, 'passphrase')).toBeNull()
  })

  it('offers a new identity when this Mac cannot open its own, and not when the folder is merely too full', async () => {
    let state: FolderView['status']['state'] = 'identity-unreadable'
    const b = folderBridge(() => view({ enabled: true, path: '/d', hasPassphrase: true }, { state }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-new-identity-button')))
    expect(b.requests).toContainEqual({ kind: 'folder-new-identity' })
    mounted!.unmount()
    mounted = null
    state = 'too-many-files'
    const again = await openPage('#files/sync')
    expect(again.textContent).toContain(t('sync.folder-too-many'))
    expect(again.textContent).not.toContain(t('sync.folder-new-identity-button'))
  })

  it('says so on the row of the page of the files, where « Désactivée » would be false', async () => {
    folderBridge(() => view({ enabled: true }, { state: 'ok', at: 1 }))
    const page = await openPage('#files')
    expect(page.querySelector('main [data-subpage-entry="sync"] .subpage-state')?.textContent).toBe(t('sync.state-folder'))
  })

  it('asks for the same least length as the seal does', () => {
    expect(FOLDER_PASSPHRASE_MIN).toBe(MAC_SYNC_PASSPHRASE_MIN)
  })
})
