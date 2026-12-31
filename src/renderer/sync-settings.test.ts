// @vitest-environment happy-dom
// The page « Synchronisation » of the Settings (SyncSettings.tsx) in the window mounted in a document: the row on the page of the files, the subpage, what each control
// asks of the main process, the sheet that adds an iPhone, the question of the pairing, the countdowns that move, and what leaving the page does (it closes the window).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { en } from '@shared/i18n-en'
import { es } from '@shared/i18n-es'
import { fr } from '@shared/i18n-fr'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import type { FolderConflict, FolderView, SyncReply, SyncRequest, SyncStatus } from '@shared/sync-ipc'
import { MAC_SYNC_PASSPHRASE_MIN } from '../main/mac-sync-file'
import { FOLDER_PASSPHRASE_MIN, groupedCode } from './MacFolderSettings'
import { button, click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { SettingsView, SettingsWindow } from './SettingsWindow'
import { countdown } from './SyncSettings'

let mounted: Mounted | null = null

const OFF: SyncStatus = { firewall: 'none', available: true, enabled: false, categories: { structure: true, settings: false, archive: false, todayTabs: false }, listening: false, pairing: null, pairingFailure: null, confirm: null, devices: [], identityReplaced: false, justPaired: null, lastExchange: null, closedShown: null, problem: null }
const ON: SyncStatus = { ...OFF, enabled: true }

const snapshot = (platform = 'darwin'): UiSnapshot => ({ state: createInitialState({ now: 1, newId: () => 'id' }), extensions: [], downloads: [], runtime: { tabs: {} }, platform }) as unknown as UiSnapshot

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

async function openPage(hash: string, platform?: string): Promise<HTMLElement> {
  location.hash = hash
  // The window hears the change of address after a task; with the timers faked the task is run by hand.
  if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0)
  else await new Promise((resolve) => setTimeout(resolve, 0))
  mounted = mount(createElement(SettingsView, { snapshot: snapshot(platform), initialQuery: '' }))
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
    expect(entry?.querySelector('.pref-label')?.textContent).toBe('Avec votre iPhone, sur le réseau local')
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

  it('gives the Macs their own row and state, on macOS', async () => {
    bridge(() => ON)
    const page = await openPage('#files')
    const rows = [...page.querySelectorAll('main [data-subpage-entry="sync"]')]
    expect(rows.map((row) => row.querySelector('.pref-label')?.textContent)).toEqual(['Avec votre iPhone, sur le réseau local', 'Entre vos Mac, par un dossier'])
  })

  it('offers the folder on Windows and Linux too', async () => {
    bridge(() => ON)
    for (const platform of ['win32', 'linux']) {
      mounted?.unmount()
      const page = await openPage('#files', platform)
      expect(page.querySelectorAll('main [data-subpage-entry="sync"]')).toHaveLength(2)
    }
  })

  // The window reads the system in the snapshot (api.ts) and draws the sentences kept for Windows and Linux: none of this page names a Mac there.
  it.each(['fr', 'en', 'es'] as const)('names no Mac on Windows or Linux, on the row and on the page (%s)', async (language) => {
    setLanguage(language)
    for (const platform of ['win32', 'linux']) {
      for (const hash of ['#files', '#files/sync']) {
        mounted?.unmount()
        const given = snapshot(platform)
        given.state.settings = { ...given.state.settings, interfaceTranslated: true, language }
        installBridge({ getSnapshot: async () => given, sync: async (): Promise<SyncReply> => ({ ok: true, status: { ...ON, available: false } }) })
        location.hash = hash
        await new Promise((resolve) => setTimeout(resolve, 0))
        mounted = mount(createElement(SettingsWindow))
        await settle()
        const rows = [...mounted.container.querySelectorAll('main [data-subpage-entry="sync"], main .subpage-head ~ *')]
        expect(rows.length).toBeGreaterThan(0)
        for (const row of rows) expect(textOf(row)).not.toMatch(/\bMacs?\b/)
      }
    }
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
    for (const word of ['mots de passe', 'cookies', 'sessions', 'connexions automatiques', 'historique', 'signets', 'liste de lecture']) expect(sentence).toContain(word)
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
    const b = bridge(() => ({ ...ON, listening: true, pairing: { qr: 'lucium-sync:1/' + 'A'.repeat(43) + '/' + 'B'.repeat(22) + '/49213/192.168.1.20', code: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', address: 'mac.local:49213', remainingMs: 95_000, expired: false } }))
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
    expect(box?.querySelector('.sync-code')?.textContent).toBe('ABC 234')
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
    expect(box?.querySelector('.sync-code')?.textContent).toBe('ABC 234')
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

  const QR = 'lucium-sync:1/' + 'A'.repeat(43) + '/' + 'B'.repeat(22) + '/49213/192.168.1.20'
  const PAIRING = { qr: QR, code: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', address: 'mac.local:49213', remainingMs: 95_000, expired: false }
  const EXPIRED = { qr: '', code: '', address: '', remainingMs: 0, expired: true }
  const refused = (request: SyncRequest): SyncReply | null => (request.kind === 'pair-start' ? { ok: false, message: t('sync.error.port'), status: ON } : null)
  const seconds = async (count: number) => act(async () => void (await vi.advanceTimersByTimeAsync(count * 1000)))
  const alerts = (page: Element) => [...page.querySelectorAll('[role="alert"]')].map((one) => one.textContent)

  it('keeps the sentence of a refusal through the readings of every second, until an action succeeds (card 2036)', async () => {
    vi.useFakeTimers()
    const b = bridge(() => ON, refused)
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.add-button')))
    await seconds(5)
    expect(b.kinds().filter((kind) => kind === 'status').length).toBeGreaterThan(4)
    expect(alerts(page)).toEqual([t('sync.error.port')])
    await click([...page.querySelectorAll<HTMLInputElement>('main input[type="checkbox"]')][2]!)
    expect(alerts(page)).toEqual([])
  })

  it('shows the sentence of a reading that fails (card 2036)', async () => {
    vi.useFakeTimers()
    let failing = false
    bridge(() => ON, () => (failing ? { ok: false, message: t('sync.error.locked'), status: ON } : null))
    const page = await openPage('#files/sync')
    failing = true
    await seconds(1)
    expect(alerts(page)).toEqual([t('sync.error.locked')])
  })

  it('copies the address and the code by their own buttons, and draws a new code (card 2039)', async () => {
    const b = bridge(() => ({ ...ON, pairing: PAIRING }))
    const page = await openPage('#files/sync')
    await click(page.querySelector(`button[aria-label="${t('sync.copy-address-label')}"]`)!)
    await click(page.querySelector(`button[aria-label="${t('sync.copy-code-label')}"]`)!)
    await click(button(page, t('sync.add-new-code')))
    expect(b.kinds().filter((kind) => kind !== 'status')).toEqual(['copy-address', 'copy-code', 'pair-start'])
  })

  it('offers no new code and no copy without a sheet (card 2039)', async () => {
    bridge(() => ON)
    const page = await openPage('#files/sync')
    expect(page.textContent).not.toContain(t('sync.add-new-code'))
    expect(page.textContent).not.toContain(t('sync.copy'))
  })

  it('says the code expired, with nothing left of it, and offers a new one or to close (card 2040)', async () => {
    const b = bridge(() => ({ ...ON, pairing: EXPIRED }))
    const page = await openPage('#files/sync')
    expect(page.textContent).toContain(t('sync.add-expired'))
    expect(page.querySelector('.sync-qr')).toBeNull()
    expect(page.querySelector('.sync-fields')).toBeNull()
    expect(page.querySelector('[role="timer"]')).toBeNull()
    await click(button(page, t('sync.add-new-code')))
    await click(button(page, t('sync.add-close')))
    expect(b.kinds().filter((kind) => kind !== 'status')).toEqual(['pair-start', 'pair-close'])
  })

  it.each([
    ['other', 'sync.add-failed'],
    ['phone', 'sync.add-failed-phone']
  ] as const)('says the attempt failed, alone, with a new code, when the sheet is gone (%s); the sentence stays (card 2042)', async (failure, key) => {
    vi.useFakeTimers()
    const b = bridge(() => ({ ...ON, pairingFailure: failure }))
    const page = await openPage('#files/sync')
    await seconds(5)
    expect(alerts(page)).toEqual([t(key)])
    expect([...page.querySelectorAll('.sync-sheet button')].map((one) => one.textContent)).toEqual([t('sync.add-new-code')])
    await click(button(page, t('sync.add-new-code')))
    expect(b.requests).toContainEqual({ kind: 'pair-start' })
  })

  it('says the code expired and keeps « Annuler », whatever attempt came before (card 2040)', async () => {
    bridge(() => ({ ...ON, pairing: EXPIRED, pairingFailure: 'other' }))
    const page = await openPage('#files/sync')
    expect(page.textContent).toContain(t('sync.add-expired'))
    expect([...page.querySelectorAll('.sync-sheet .sync-buttons button')].map((one) => one.textContent)).toEqual([t('sync.add-new-code'), t('sync.add-close')])
  })

  it('says the attempt failed inside a sheet that still takes a code (card 2042)', async () => {
    bridge(() => ({ ...ON, pairing: PAIRING, pairingFailure: 'other' }))
    const page = await openPage('#files/sync')
    expect(alerts(page)).toEqual([t('sync.add-failed')])
    expect(page.querySelector('.sync-qr')).not.toBeNull()
    expect([...page.querySelectorAll('.sync-sheet .sync-buttons button')].map((one) => one.textContent)).toEqual([t('sync.add-new-code'), t('sync.add-close')])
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
    const alert = page.querySelector<HTMLElement>('[role="alert"]')!
    expect(alert.textContent).toContain(t('sync.error.internal'))
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[sync]'), expect.anything())
    // Not a red line alone: the detail is one click away, and the request can be made again.
    await click(button(alert, 'Voir le détail'))
    expect(location.hash).toContain('about')
  })

  it('asks again on « Réessayer », and draws the page once it is answered', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    let broken = true
    installBridge({ sync: vi.fn(async () => (broken ? Promise.reject(new Error('gone')) : { ok: true, status: OFF })) })
    const page = await openPage('#files/sync')
    broken = false
    await click(button(page.querySelector<HTMLElement>('[role="alert"]')!, 'Réessayer'))
    await settle()
    expect(page.querySelector('[role="alert"]')).toBeNull()
  })

  it('says « Erreur » on the rows of the page when the state cannot be read, or when an open synchronization hears no iPhone', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    installBridge({ sync: vi.fn(async () => Promise.reject(new Error('gone'))) })
    const page = await openPage('#files')
    const state = (id: string) => page.querySelector(`[data-subpage-entry="${id}"]`)!.textContent
    expect(state('sync')).toContain('Erreur')
    mounted!.unmount()
    bridge(() => ({ ...ON, listening: false, devices: [{ id: 'a', name: 'iPhone', platform: 'ios' }] as never }))
    const deaf = await openPage('#files')
    expect(deaf.querySelector('[data-subpage-entry="sync"]')!.textContent).toContain('Erreur')
    mounted!.unmount()
    bridge(() => OFF)
    expect((await openPage('#files')).querySelector('[data-subpage-entry="sync"]')!.textContent).toContain('Désactivée')
  })
})

describe('the page and time', () => {
  it('reads the state again every second while it is on screen, and the countdown of the pairing moves', async () => {
    vi.useFakeTimers()
    let remaining = 95_000
    const sheet = (): SyncStatus => ({ ...ON, listening: true, pairing: { qr: 'lucium-sync:1/' + 'A'.repeat(43) + '/' + 'B'.repeat(22) + '/49213/192.168.1.20', code: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', address: 'mac.local:49213', remainingMs: remaining, expired: false } })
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
    keepPhrase: false,
    phraseKept: false,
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

  const PHRASE = 'quatre mots que je retiendrai'
  const CODE = 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z'

  it('is off by default: its switch, what is synchronised and what never is, and nothing else', async () => {
    const b = folderBridge(() => view())
    const page = await openPage('#files/sync')
    const text = textOf(page)
    for (const key of ['sync.folder-synced-title', 'sync.folder-synced-spaces', 'sync.folder-never-title', 'sync.folder-never-cookies', 'sync.folder-never-passwords', 'sync.folder-never-other', 'sync.folder-how'] as const) expect(text).toContain(textOf({ textContent: t(key) } as Element))
    for (const word of ['Historique', 'signets', 'liste de lecture']) expect(t('sync.folder-never-other')).toContain(word)
    const on = page.querySelector<HTMLInputElement>(`main input[aria-label="${t('sync.folder-switch-label')}"]`)!
    expect(on.checked).toBe(false)
    expect(page.textContent).not.toContain(t('sync.folder-choose'))
    expect(field(page, 'passphrase')).toBeNull()
    await click(on)
    expect(b.requests).toContainEqual({ kind: 'folder-enable', on: true })
  })

  it('names no service in any text of the folder, in the three catalogues (AGENTS.md §5: Lucium names none)', () => {
    for (const [language, catalogue] of Object.entries({ fr, en, es })) {
      const texts = Object.entries(catalogue).filter(([key]) => key.startsWith('sync.folder'))
      expect(texts.length, language).toBeGreaterThan(40)
      for (const [key, text] of texts) expect(text, `${language} ${key}`).not.toMatch(/icloud|onedrive|dropbox|google drive|nextcloud|syncthing|\bbox\.com/i)
    }
  })

  it('asks for the folder by the dialog of the system: the page names no path', async () => {
    const b = folderBridge(() => view({ enabled: true }, { state: 'no-folder' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-choose')))
    expect(b.requests).toContainEqual({ kind: 'folder-choose' })
  })

  it('first device, step 1: the folder and the phrase typed ONCE, with a gauge whose word says the level; « Continuer » waits for both', async () => {
    const b = folderBridge(() => view({ enabled: true, path: null }, { state: 'no-folder' }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain(t('sync.folder-step-1'))
    // One field for the phrase, none to confirm it, and no box « Premier appareil ».
    expect(page.querySelectorAll('main input[data-folder="passphrase"]')).toHaveLength(1)
    expect(field(page, 'confirmation')).toBeNull()
    // Only the two switches of the page (the iPhone's and the folder's): no box « premier appareil ».
    expect(boxes(page)).toHaveLength(2)
    expect(button(page, t('sync.folder-continue')).disabled).toBe(true)
    const word = () => page.querySelector('main .sync-gauge-word')?.textContent
    await type(field(page, 'passphrase')!, 'court')
    expect(word()).toBe(t('sync.folder-gauge-short'))
    await type(field(page, 'passphrase')!, 'douze lettres')
    expect(word()).toBe(t('sync.folder-gauge-fair'))
    await type(field(page, 'passphrase')!, 'une phrase de seize')
    expect(word()).toBe(t('sync.folder-gauge-strong'))
    await type(field(page, 'passphrase')!, PHRASE)
    expect(word()).toBe(t('sync.folder-gauge-very-strong'))
    // Long enough but no folder yet: not sent.
    expect(button(page, t('sync.folder-continue')).disabled).toBe(true)
    expect(b.requests.filter((request) => request.kind === 'folder-code-new')).toEqual([])
    // The phrase is hidden, and shown on request.
    expect(field(page, 'passphrase')!.type).toBe('password')
    await click(button(page, t('sync.folder-phrase-show')))
    expect(field(page, 'passphrase')!.type).toBe('text')
  })

  it('first device, step 2: « Continuer » sends the phrase once, wipes it from the page, and shows the code big, copied with dashes', async () => {
    let held = false
    const b = bridge(() => OFF, (request) => {
      if (request.kind === 'folder-code-new') held = true
      const answer = { ok: true as const, status: OFF, folder: view({ enabled: true, path: '/d', hasPassphrase: held, hasCode: held }, { state: held ? 'ok' : 'no-passphrase', at: 1 }) }
      return request.kind === 'folder-code-new' || request.kind === 'folder-code-rotate' ? { ...answer, code: request.kind === 'folder-code-new' ? CODE : 'ZYXWV-UTSRQ-PONML-KJIHG-FEDCB-A' } : answer
    })
    const written: string[] = []
    installBridge({ sync: b.sync, writeClipboardText: async (text: string) => (written.push(text), true) })
    const page = await openPage('#files/sync')
    expect(page.querySelector('[data-folder="code-shown"]')).toBeNull()
    await type(field(page, 'passphrase')!, PHRASE)
    await click(button(page, t('sync.folder-continue')))
    expect(b.requests.filter((request) => request.kind === 'folder-code-new')).toEqual([{ kind: 'folder-code-new', passphrase: PHRASE }])
    expect(textOf(page)).toContain(t('sync.folder-step-2'))
    expect(field(page, 'passphrase')).toBeNull()
    expect(page.textContent).not.toContain(PHRASE)
    // In groups of four, to be read aloud; the copy carries dashes.
    expect(page.querySelector('[data-folder="code-shown"]')?.textContent).toBe('ABCD EFGH IJKL MNOP QRST UVWX YZ')
    await click(button(page, t('sync.folder-code-copy')))
    expect(written).toEqual(['ABCD-EFGH-IJKL-MNOP-QRST-UVWX-YZ'])
    expect(textOf(page)).toContain(t('sync.folder-code-pasted-hint'))
    // No promise the engine cannot keep (a life of 24 hours, an old code that stops working).
    expect(textOf(page)).not.toMatch(/24 ?h|expire|invalid/i)
    await click(button(page, t('sync.folder-code-rotate')))
    expect(b.requests).toContainEqual({ kind: 'folder-code-rotate' })
    expect(page.querySelector('[data-folder="code-shown"]')?.textContent).toBe('ZYXW VUTS RQPO NMLK JIHG FEDC BA')
    // « Terminé »: the page keeps nothing of the code.
    await click(button(page, t('sync.folder-done')))
    expect(page.querySelector('[data-folder="code-shown"]')).toBeNull()
    expect(page.textContent).not.toContain('ZYXW')
  })

  it('first device in at most 4 gestures: the switch, the folder, the phrase, Continuer; the code is drawn by Lucium', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/d' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    expect(boxes(page)).toHaveLength(2)
    await type(field(page, 'passphrase')!, PHRASE)
    await click(button(page, t('sync.folder-continue')))
    expect(b.requests.filter((request) => request.kind.startsWith('folder-')).map((request) => request.kind)).toEqual(['folder-code-new'])
  })

  it('refuses a phrase of 11 characters and sends nothing', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/d' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    await type(field(page, 'passphrase')!, 'onze lettre')
    expect(button(page, t('sync.folder-continue')).disabled).toBe(true)
    await act(async () => {
      field(page, 'passphrase')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(b.requests.filter((request) => request.kind === 'folder-code-new')).toEqual([])
  })

  it('« Annuler » turns the switch off again', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/d' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-cancel')))
    expect(b.requests).toContainEqual({ kind: 'folder-enable', on: false })
  })

  it('joins in two gestures once the folder is chosen: the code pasted and the phrase, in one request, both wiped from the page', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/Volumes/Disk' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-have-code')))
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
    expect(page.textContent).not.toContain(t('sync.folder-code-recognised'))
    // A text that cannot be a code is not recognised; the right one is, with or without dashes.
    await type(field(page, 'code')!, 'ABCDE-FGHIJ')
    expect(page.textContent).not.toContain(t('sync.folder-code-recognised'))
    await type(field(page, 'code')!, 'abcde fghij klmno pqrst uvwxy z')
    expect(page.textContent).toContain(t('sync.folder-code-recognised'))
    // The code alone does not join: the phrase is asked, once (a group begun before 1.1.26 says so by the link, below).
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
    expect(page.querySelectorAll('main input[data-folder="passphrase"]')).toHaveLength(1)
    await type(field(page, 'passphrase')!, PHRASE)
    await click(button(page, t('sync.folder-code-join-button')))
    expect(b.requests.filter((request) => request.kind === 'folder-code-join')).toEqual([{ kind: 'folder-code-join', code: 'abcde fghij klmno pqrst uvwxy z', passphrase: PHRASE }])
    expect(field(page, 'code')!.value).toBe('')
    expect(field(page, 'passphrase')!.value).toBe('')
  })

  it('a group begun before 1.1.26: the link says it, then the phrase alone (1.1.22 to 1.1.24) joins by the old request, the code never sent, the phrase wiped', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/Volumes/Disk' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-have-code')))
    // Without the link the phrase alone joins nothing.
    await type(field(page, 'passphrase')!, PHRASE)
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
    await click(button(page, t('sync.folder-older')))
    expect(textOf(page)).toContain(textOf({ textContent: t('sync.folder-older-hint') } as Element))
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(false)
    await click(button(page, t('sync.folder-code-join-button')))
    expect(b.requests.filter((request) => request.kind.startsWith('folder-') && request.kind !== 'folder-code-show')).toEqual([{ kind: 'folder-passphrase', passphrase: PHRASE, confirmation: null }])
    expect(field(page, 'passphrase')!.value).toBe('')
    expect(page.textContent).not.toContain(PHRASE)
  })

  it('a group begun by 1.1.25 with the code alone: the link, then the code alone joins with a null phrase', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/Volumes/Disk' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-have-code')))
    await type(field(page, 'code')!, CODE)
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
    await click(button(page, t('sync.folder-older')))
    await click(button(page, t('sync.folder-code-join-button')))
    expect(b.requests.filter((request) => request.kind === 'folder-code-join' || request.kind === 'folder-passphrase')).toEqual([{ kind: 'folder-code-join', code: CODE, passphrase: null }])
    expect(field(page, 'code')!.value).toBe('')
  })

  it('an older group with both given sends both; with nothing, with a folder not chosen or with a text that is no code, nothing is sent; the link goes back', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/Volumes/Disk' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-have-code')))
    await click(button(page, t('sync.folder-older')))
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
    await type(field(page, 'code')!, 'ABCDE-FGHIJ')
    await type(field(page, 'passphrase')!, PHRASE)
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
    await type(field(page, 'code')!, CODE)
    await click(button(page, t('sync.folder-code-join-button')))
    expect(b.requests.filter((request) => request.kind === 'folder-code-join')).toEqual([{ kind: 'folder-code-join', code: CODE, passphrase: PHRASE }])
    await click(button(page, t('sync.folder-older-back')))
    expect(textOf(page)).not.toContain(textOf({ textContent: t('sync.folder-older-hint') } as Element))
    await type(field(page, 'passphrase')!, PHRASE)
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
  })

  it('an older group with no folder chosen joins nothing', async () => {
    const b = folderBridge(() => view({ enabled: true, path: null }, { state: 'no-folder' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-have-code')))
    await click(button(page, t('sync.folder-older')))
    await type(field(page, 'passphrase')!, PHRASE)
    expect(button(page, t('sync.folder-code-join-button')).disabled).toBe(true)
    expect(b.requests.filter((request) => request.kind === 'folder-passphrase' || request.kind === 'folder-code-join')).toEqual([])
  })

  it('joins from the keyboard with Enter, and goes back to « premier appareil » by the link', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/Volumes/Disk' }, { state: 'no-passphrase' }))
    const page = await openPage('#files/sync')
    await click(button(page, t('sync.folder-have-code')))
    await type(field(page, 'code')!, CODE)
    await type(field(page, 'passphrase')!, PHRASE)
    await act(async () => {
      field(page, 'passphrase')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(b.requests.filter((request) => request.kind === 'folder-code-join')).toHaveLength(1)
    await click(button(page, t('sync.folder-no-code')))
    expect(textOf(page)).toContain(t('sync.folder-step-1'))
  })

  it('shows what the engine said when it refused, and keeps it while the state is read again', async () => {
    vi.useFakeTimers()
    const refused = (request: SyncRequest): SyncReply | null => (request.kind === 'folder-code-new' ? { ok: false, message: t('sync.folder-code-error.not-empty'), status: OFF, folder: view({ enabled: true, path: '/d' }, { state: 'no-passphrase' }) } : null)
    bridge(() => OFF, (request) => refused(request) ?? { ok: true, status: OFF, folder: view({ enabled: true, path: '/d' }, { state: 'no-passphrase' }) })
    const page = await openPage('#files/sync')
    await type(field(page, 'passphrase')!, PHRASE)
    await click(button(page, t('sync.folder-continue')))
    expect(page.querySelector('main [role="alert"]')?.textContent).toBe(t('sync.folder-code-error.not-empty'))
    // Refused or not, the phrase did not stay in the page.
    expect(field(page, 'passphrase')!.value).toBe('')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(page.querySelector('main [role="alert"]')?.textContent).toBe(t('sync.folder-code-error.not-empty'))
  })

  it('says a wrong code or phrase, and offers the way in again, with no word of an expired code', async () => {
    folderBridge(() => view({ enabled: true, path: '/d', hasPassphrase: true }, { state: 'not-joined', files: [{ id: 'b', state: 'wrong-passphrase' }] }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain(textOf({ textContent: t('sync.folder-not-joined') } as Element))
    expect(field(page, 'code')).not.toBeNull()
    expect(textOf(page)).not.toMatch(/24 ?h|expir/i)
  })

  it('says the folder is gone, and offers to choose where it is now', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/Volumes/Gone', hasPassphrase: true, hasCode: true }, { state: 'folder-missing' }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain(textOf({ textContent: t('sync.folder-missing') } as Element))
    await click(button(page, t('sync.folder-choose')))
    expect(b.requests).toContainEqual({ kind: 'folder-choose' })
  })

  it('says a failed reading in a sentence, with the code in small to copy, the next try and the way to try now', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/d', hasPassphrase: true, hasCode: true }, { state: 'failed', code: 'EBUSY' }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain('Windows ou un autre programme garde le fichier ouvert. Lucium réessaie tout seul.')
    expect(textOf(page)).toContain('Code : EBUSY')
    expect(textOf(page)).toContain('Nouvelle tentative dans 1 min')
    expect([...page.querySelectorAll('button')].map((el) => el.textContent)).toContain('Copier')
    expect([...page.querySelectorAll('button')].map((el) => el.textContent)).not.toContain('Détails')
    await click(button(page, 'Réessayer maintenant'))
    expect(b.requests.filter((request) => request.kind === 'folder-read')).toHaveLength(1)
  })

  it('after too many failures says what to do in the orange notice, promises no next try, and still lets one ask', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/d', hasPassphrase: true, hasCode: true }, { state: 'failed', code: 'EPERM', stopped: true }))
    const page = await openPage('#files/sync')
    expect(page.querySelector('.sync-attention')?.textContent).toBe('Fermez le programme qui utilise le dossier, puis Réessayer.')
    expect(page.textContent).not.toContain('Lucium réessaie tout seul')
    expect(page.textContent).not.toContain('Nouvelle tentative')
    await click(button(page, 'Réessayer maintenant'))
    expect(b.requests.filter((request) => request.kind === 'folder-read')).toHaveLength(1)
  })

  it('running: « Ajouter un appareil » shows the code again, and « Se retirer » forgets the phrase and turns the switch off', async () => {
    const b = bridge(() => OFF, (request) => ({ ok: true, status: OFF, folder: view({ enabled: true, path: '/d', hasPassphrase: true, hasCode: true }, { state: 'ok', at: 1 }), ...(request.kind === 'folder-code-show' ? { code: CODE } : {}) }))
    const page = await openPage('#files/sync')
    expect(page.querySelector('[data-folder="code-shown"]')).toBeNull()
    await click(button(page, t('sync.folder-add-device-button')))
    expect(b.requests).toContainEqual({ kind: 'folder-code-show' })
    expect(page.querySelector('[data-folder="code-shown"]')?.textContent).toBe('ABCD EFGH IJKL MNOP QRST UVWX YZ')
    await click(button(page, t('sync.folder-done')))
    await click(button(page, t('sync.folder-leave-button')))
    const kinds = b.requests.filter((request) => request.kind.startsWith('folder-')).map((request) => request.kind)
    expect(kinds.slice(-2)).toEqual(['folder-forget', 'folder-enable'])
  })

  it('running: « keep the phrase » is unticked by default and sends the switch', async () => {
    const b = folderBridge(() => view({ enabled: true, path: '/d', hasPassphrase: true }, { state: 'ok', at: 1 }))
    const page = await openPage('#files/sync')
    const keep = page.querySelector<HTMLInputElement>(`main input[aria-label="${t('sync.folder-keep-phrase')}"]`)!
    expect(keep.checked).toBe(false)
    expect(textOf(page)).toContain(textOf({ textContent: t('sync.folder-passphrase-held') } as Element))
    expect(textOf(page)).not.toContain(textOf({ textContent: t('sync.folder-keep-phrase-failed') } as Element))
    await click(keep)
    expect(b.requests).toContainEqual({ kind: 'folder-keep-phrase', on: true })
  })

  it.each([
    [true, 'sync.folder-passphrase-kept'],
    [false, 'sync.folder-keep-phrase-failed']
  ] as const)('running with the switch on, says whether the phrase is kept (%s)', async (phraseKept, key) => {
    folderBridge(() => view({ enabled: true, path: '/d', hasPassphrase: true, keepPhrase: true, phraseKept }, { state: 'ok', at: 1 }))
    const page = await openPage('#files/sync')
    expect(textOf(page)).toContain(textOf({ textContent: t(key) } as Element))
  })

  it('groups a code by four, with spaces to read it and dashes to copy it', () => {
    expect(groupedCode(CODE, ' ')).toBe('ABCD EFGH IJKL MNOP QRST UVWX YZ')
    expect(groupedCode(CODE.toLowerCase(), '-')).toBe('abcd-efgh-ijkl-mnop-qrst-uvwx-yz')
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

  it('shows the versions that were set aside on « Voir et rétablir », puts one back by its line alone, and closes when none is left or it is gone', async () => {
    const line: FolderConflict = {
      id: '["tab","t","customTitle"]', settledAt: 5, peer: 'mac', kind: 'tab', entityId: 't', field: 'customTitle', reason: 'newer', winner: 'remote', label: 'Route',
      kept: { t: 'text', text: 'Route' }, lost: { t: 'text', text: 'Bureau' }, keptAt: 4, lostAt: 3, restore: { type: 'set', kind: 'tab', id: 't', field: 'customTitle', value: 'Bureau' }, from: 'Portable'
    }
    const folder = view({ enabled: true, path: '/d', hasPassphrase: true, lastConflicts: { count: 1, at: 5 } }, { state: 'ok', at: 1 })
    let gone = false
    const b = bridge(() => OFF, (request) =>
      request.kind === 'folder-conflicts' ? { ok: true, status: OFF, folder, conflicts: [line] }
      : request.kind === 'folder-conflict-restore' ? (gone ? { ok: false, message: 'partie', status: OFF, folder } : { ok: true, status: OFF, folder, conflicts: [] })
      : { ok: true, status: OFF, folder })
    const page = await openPage('#files/sync')
    const sheet = () => document.querySelector('.sync-conflict')
    const open = async () => {
      await click(button(page, t('sync.folder-conflicts-show')))
      await click(button(sheet()!, t('sync-conflict.compare')))
    }
    await open()
    // Each computer beside its own change: « Bureau » was typed here, « Route » on the other one.
    expect([...sheet()!.querySelectorAll('.sc-rows li')].map((row) => [row.querySelector('.sc-device')?.textContent, /Bureau|Route/.exec(row.querySelector('.sc-text')?.textContent ?? '')?.[0]])).toEqual([[t('sync.folder-conflict-here'), 'Bureau'], ['Portable', 'Route']])
    expect(textOf(sheet()!)).toContain(t('sync.folder-conflict-newer'))
    expect(textOf(sheet()!)).not.toContain('iPhone')
    expect(textOf(sheet()!)).toContain('Bureau')
    await click(button(sheet()!, t('sync-conflict.restore')))
    expect(b.requests).toContainEqual({ kind: 'folder-conflict-restore', id: line.id })
    expect(sheet()).toBeNull()
    gone = true
    await open()
    await click(button(sheet()!, t('sync-conflict.restore')))
    expect(sheet()).toBeNull()
    expect(textOf(page)).toContain('partie')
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
    // The iPhone's row stays « Désactivée », which is true of the iPhone; the Macs' row says theirs.
    expect([...page.querySelectorAll('main [data-subpage-entry="sync"] .subpage-state')].map((state) => state.textContent)).toEqual([t('sync.state-off'), t('settings.sync-activee')])
  })

  it('asks for the same least length as the seal does', () => {
    expect(FOLDER_PASSPHRASE_MIN).toBe(MAC_SYNC_PASSPHRASE_MIN)
  })
})
