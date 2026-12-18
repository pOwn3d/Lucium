// @vitest-environment happy-dom
// The panel of the resources mounted in a document: what ☾ and ✕ of a row say, and when. « Onglet mis en veille » is said in a live region, so a
// screen reader hears it: it must be true (the main process answered that it was done), and not said for a tab that was refused or a request lost.

import { createElement } from 'react'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { RELEASE_MEASURE_MS, RELEASE_UNDO_MS, memoryGauge, resourceActionDone, type ReleaseOutcome, type ResourceAction, type ResourceActionReply, type ResourceReport } from '@shared/resources'
import { ResourcePanel } from './ResourcePanel'
import { resetReleaseMemory } from './resource-release-memory'
import { frenchSpaces } from '@shared/french-typography'
import { click, mount, settle, type Mounted } from './dom.test-support'

const REPORT: ResourceReport = {
  memoryMb: 2000,
  cpu: 10,
  gauge: memoryGauge(2048, 16 * 1024, 1),
  tabs: [
    { tabId: 't1', name: 'Twitch', url: 'https://twitch.example/', memoryMb: 584, cpu: 7.4 },
    { tabId: 't2', name: 'Perso', url: 'https://perso.example/', memoryMb: 278, cpu: 0.2, pinned: true }
  ],
  others: { count: 4, memoryMb: 1100, cpu: 2.4, gpuMemoryMb: 900, gpuCpu: 1.8, tabCount: 0, tabMemoryMb: 0 },
  byCpu: {
    tabs: [
      { tabId: 't2', name: 'Perso', url: 'https://perso.example/', memoryMb: 278, cpu: 45, pinned: true },
      { tabId: 't1', name: 'Twitch', url: 'https://twitch.example/', memoryMb: 584, cpu: 7.4 }
    ],
    others: { count: 4, memoryMb: 1100, cpu: 2.4, gpuMemoryMb: 900, gpuCpu: 1.8, tabCount: 0, tabMemoryMb: 0 }
  },
  more: { tabs: [], others: { count: 4, memoryMb: 1100, cpu: 2.4, gpuMemoryMb: 900, gpuCpu: 1.8, tabCount: 0, tabMemoryMb: 0 } },
  byCpuMore: { tabs: [], others: { count: 4, memoryMb: 1100, cpu: 2.4, gpuMemoryMb: 900, gpuCpu: 1.8, tabCount: 0, tabMemoryMb: 0 } },
  levels: [
    { level: 'low', count: 0, memoryMb: 0, cpu: 0, siteTabs: 0 },
    { level: 'medium', count: 3, memoryMb: 900, cpu: 2, siteTabs: 0 },
    { level: 'high', count: 5, memoryMb: 2000, cpu: 4, siteTabs: 2 }
  ]
}

let mounted: Mounted | null = null
let answer: (reply: ResourceActionReply) => void = () => undefined
let fail: (error: Error) => void = () => undefined
let asked: ResourceAction[] = []
/** Draws the panel again with new figures, as the main process does every 2 s. */
let push: (report: ResourceReport) => void = () => undefined

/** The main process says which spaces are locked. */
let lock: (spaceIds: string[]) => void = () => undefined

/** The panel with two rows; each action waits for `answer` or `fail`. */
function panel(): HTMLElement {
  asked = []
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = {
    onResources: (listener) => {
      push = (report) => act(() => listener(report))
      listener(REPORT)
      return () => undefined
    },
    resourcePanel: () => undefined,
    onSnapshot: (listener) => {
      lock = (lockedSpaces) => act(() => listener({ state: createInitialState({ now: 0, newId: () => 'x' }), platform: 'darwin', lock: { lockedSpaces } } as unknown as UiSnapshot))
      return () => undefined
    },
    getSnapshot: () => new Promise(() => undefined),
    resourceAction: (action) => {
      asked.push(action)
      return new Promise<ResourceActionReply>((resolve, reject) => {
        answer = resolve
        fail = reject
      })
    }
  }
  mounted = mount(createElement(ResourcePanel, { closing: false, onClose: () => undefined }))
  return mounted.container
}

const said = (container: Element): string => container.querySelector('.rp-notice')?.textContent ?? ''
const named = (container: Element, label: string): Element => {
  const found = container.querySelector(`[aria-label="${label}"]`)
  if (!found) throw new Error(`nothing is named "${label}"`)
  return found
}

beforeEach(() => {
  setLanguage('fr')
  resetReleaseMemory()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

describe('what the main process answers to ☾ and ✕', () => {
  it('is a success only when it says the tab was put to sleep or closed', () => {
    expect(resourceActionDone({ done: true })).toBe(true)
    expect(resourceActionDone({ done: false })).toBe(false)
    expect(resourceActionDone(null)).toBe(false)
    expect(resourceActionDone({ woken: 3 })).toBe(false)
    expect(resourceActionDone({ released: { level: 'low', slept: 3, refused: { unsent: 0, confirm: 0, other: 0, slow: 0 } } })).toBe(false)
  })
})

describe('the ranking of the rows', () => {
  const rows = (container: Element): string[] => [...container.querySelectorAll('.rp-row .rp-name')].map((el) => el.textContent ?? '')

  it('changes with « Processeur » and « Mémoire », keeps the state of the buttons and is kept for the next panel', async () => {
    const container = panel()
    expect(rows(container)).toEqual(['Twitch', 'Perso'])
    await click(container.querySelector('.rp-sort [role="radio"]:last-child')!)
    expect(rows(container)).toEqual(['Perso', 'Twitch'])
    expect(container.querySelector('.rp-sort [role="radio"]:last-child')?.getAttribute('aria-checked')).toBe('true')
    expect(container.querySelector('.rp-sort [role="radio"]:first-child')?.getAttribute('aria-checked')).toBe('false')
    // The panel is closed and opened again: it starts from the ranking chosen last.
    mounted?.unmount()
    expect(rows(panel())).toEqual(['Perso', 'Twitch'])
    await click(mounted!.container.querySelector('.rp-sort [role="radio"]:first-child')!)
    expect(rows(mounted!.container)).toEqual(['Twitch', 'Perso'])
  })
})

describe('the arrows on the ranking', () => {
  it('stay on the segmented control: the panel does not send the focus to the rows', async () => {
    const container = panel()
    const [memory, cpu] = [...container.querySelectorAll<HTMLElement>('.rp-sort [role="radio"]')]
    memory!.focus()
    await settle(() => void memory!.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })))
    expect(document.activeElement).toBe(cpu)
    expect(cpu!.getAttribute('aria-checked')).toBe('true')
  })
})

describe('☾ of a row', () => {
  it('says nothing before the answer, then « Onglet mis en veille » once the main process did it', async () => {
    const container = panel()
    await click(named(container, t('resources.mettre-en-veille-name', { name: 'Twitch' })))
    expect(asked).toEqual([{ kind: 'sleep', tabId: 't1' }])
    expect(said(container)).toBe('')
    await settle(() => answer({ done: true }))
    expect(said(container)).toBe(t('taskmanager.onglet-mis-en-veille'))
  })

  it('says that the tab could not be put to sleep when the main process refused it', async () => {
    const container = panel()
    await click(named(container, t('resources.mettre-en-veille-name', { name: 'Twitch' })))
    await settle(() => answer({ done: false }))
    expect(said(container)).toBe(t('resources.veille-impossible'))
  })

  it('says the same when the request is lost, and the error is in the console', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const container = panel()
    await click(named(container, t('resources.mettre-en-veille-name', { name: 'Twitch' })))
    await settle(() => fail(new Error('the window is gone')))
    expect(said(container)).toBe(t('resources.veille-impossible'))
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('the action sleep of the panel failed'), 'the window is gone')
  })
})

describe('✕ of a row', () => {
  it('says what was done once it was: a pinned tab stays pinned', async () => {
    const container = panel()
    await click(named(container, t('resources.fermer-garder-epingle-name', { name: 'Perso' })))
    expect(asked).toEqual([{ kind: 'close', tabId: 't2' }])
    expect(said(container)).toBe('')
    await settle(() => answer({ done: true }))
    expect(said(container)).toBe(t('taskmanager.onglet-epingle-ferme'))
  })

  it('says that the tab could not be closed when nothing was done', async () => {
    const container = panel()
    await click(named(container, t('resources.archiver-name', { name: 'Twitch' })))
    await settle(() => answer(null))
    expect(said(container)).toBe(t('resources.fermeture-impossible'))
  })
})

describe('« Libérer maintenant »', () => {
  const outcome = (patch: Partial<ReleaseOutcome> = {}): ReleaseOutcome => ({ level: 'medium', slept: 3, refused: { unsent: 0, confirm: 0, other: 0, slow: 0 }, ...patch })
  const level = (container: Element, name: string): HTMLButtonElement => {
    const found = [...container.querySelectorAll<HTMLButtonElement>('.rp-level')].find((one) => one.querySelector('b')?.textContent === name)
    if (!found) throw new Error(`no strength "${name}"`)
    return found
  }
  const undoButton = (container: Element): Element | null => container.querySelector('[data-action="resources-undo"]')
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('asks for the strength that was pressed, says how many it takes while it runs, then how it ended', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    expect(asked).toEqual([{ kind: 'sleep-level', level: 'medium' }])
    expect(said(container)).toBe(t('resources.liberer-en-cours.other', { count: 3 }))
    expect(container.querySelector('.rp-release')?.getAttribute('aria-busy')).toBe('true')
    await settle(() => answer({ released: outcome() }))
    expect(said(container)).toBe('3 onglets mis en veille')
    expect(container.querySelector('.rp-release')?.getAttribute('aria-busy')).toBe('false')
    expect(undoButton(container)).not.toBeNull()
  })

  it('takes one run at a time: the buttons wait, and a second press asks for nothing', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    for (const one of container.querySelectorAll('.rp-level')) expect(one.getAttribute('aria-disabled')).toBe('true')
    await click(level(container, 'Fort'))
    await click(level(container, 'Moyen'))
    expect(asked).toHaveLength(1)
    await settle(() => answer({ released: outcome() }))
    await click(level(container, 'Fort'))
    expect(asked).toHaveLength(2)
    // The sentence and the « Annuler » of the first run give way to the new run: they would undo the wrong one.
    expect(said(container)).toBe(t('resources.liberer-en-cours.other', { count: 5 }))
    expect(undoButton(container)).toBeNull()
  })

  it('says how many went and why the others stayed awake, never which', async () => {
    const container = panel()
    await click(level(container, 'Fort'))
    await settle(() => answer({ released: outcome({ level: 'high', slept: 11, refused: { unsent: 2, confirm: 1, other: 0, slow: 0 } }) }))
    expect(said(container)).toBe(t('resources.liberer-partiel', { slept: 11, total: 14, reasons: `${t('resources.refus-texte.other', { count: 2 })}, ${t('resources.refus-confirmation.one', { count: 1 })}` }))
  })

  it('says it could not be done when the main process refused or the request was lost, and offers nothing to undo', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    for (const failure of [() => answer(null), () => fail(new Error('the window is gone'))]) {
      const container = panel()
      await click(level(container, 'Moyen'))
      await settle(failure)
      expect(said(container)).toBe(t('resources.liberer-impossible'))
      expect(undoButton(container)).toBeNull()
      mounted?.unmount()
      mounted = null
    }
  })

  it('says nothing was done when nothing could sleep, and offers nothing to undo', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome({ slept: 0 }) }))
    expect(said(container)).toBe(t('resources.rien-a-endormir'))
    expect(undoButton(container)).toBeNull()
  })

  it(`measures what was really freed ${RELEASE_MEASURE_MS / 1000} s later, from the total before and after`, async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    push({ ...REPORT, memoryMb: 1100 })
    await act(async () => void vi.advanceTimersByTime(RELEASE_MEASURE_MS))
    expect(said(container)).toBe(frenchSpaces('3 onglets mis en veille, ≈ 900 Mo libérés (mesuré).'))
  })

  it('leaves the gain out when the total did not go down by a measurable amount', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    push({ ...REPORT, memoryMb: 1990 })
    await act(async () => void vi.advanceTimersByTime(RELEASE_MEASURE_MS))
    expect(said(container)).toBe('3 onglets mis en veille')
  })

  it(`takes « Annuler » away after ${RELEASE_UNDO_MS / 1000} s`, async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    await act(async () => void vi.advanceTimersByTime(RELEASE_UNDO_MS - 1))
    expect(undoButton(container)).not.toBeNull()
    await act(async () => void vi.advanceTimersByTime(1))
    expect(undoButton(container)).toBeNull()
  })

  it('« Annuler » asks the main process to load the tabs again and says how many', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    await click(undoButton(container)!)
    expect(asked.at(-1)).toEqual({ kind: 'undo-level' })
    await settle(() => answer({ woken: 3 }))
    expect(said(container)).toBe(t('resources.annulation.other', { count: 3 }))
    expect(undoButton(container)).toBeNull()
  })

  it('says when « Annuler » could not be done, and when every tab was opened meanwhile', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    await click(undoButton(container)!)
    await settle(() => answer(null))
    expect(said(container)).toBe(t('resources.annulation-impossible'))
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    await click(undoButton(container)!)
    await settle(() => answer({ woken: 0 }))
    expect(said(container)).toBe(t('resources.annulation-rien'))
  })

  it('drops « Annuler » when a row is put to sleep or closed after the run: the sentence it went with is gone', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    await click(named(container, t('resources.archiver-name', { name: 'Twitch' })))
    expect(undoButton(container)).toBeNull()
  })
  // What the chef saw: the sentence that says how many tabs stayed awake vanished when the panel was opened again.
  const reopen = (): HTMLElement => {
    mounted?.unmount()
    // The same bridge, a new panel: what is asked next is answered by the same `answer`.
    mounted = mount(createElement(ResourcePanel, { closing: false, onClose: () => undefined }))
    return mounted.container
  }
  const dismissButton = (container: Element): HTMLElement | null => container.querySelector('[data-action="resources-dismiss"]')

  it('keeps the sentence of the last run when the panel is closed and opened again, with its « Annuler »', async () => {
    const container = panel()
    await click(level(container, 'Fort'))
    await settle(() => answer({ released: outcome({ level: 'high', slept: 30, refused: { unsent: 1, confirm: 0, other: 0, slow: 11 } }) }))
    const sentence = t('resources.liberer-partiel', { slept: 30, total: 42, reasons: `${t('resources.refus-texte.one', { count: 1 })}, ${t('resources.refus-lent.other', { count: 11 })}` })
    expect(said(container)).toBe(sentence)
    const again = reopen()
    expect(said(again)).toBe(sentence)
    expect(undoButton(again)).not.toBeNull()
    expect(dismissButton(again)).not.toBeNull()
  })

  it('catches the answer of a run that ends while the panel is closed, and shows it when it opens', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    mounted?.unmount()
    mounted = null
    await settle(() => answer({ released: outcome({ slept: 5, refused: { unsent: 0, confirm: 0, other: 0, slow: 2 } }) }))
    const again = reopen()
    expect(said(again)).toBe(t('resources.liberer-partiel', { slept: 5, total: 7, reasons: t('resources.refus-lent.other', { count: 2 }) }))
  })

  it('shows that a run is going on when the panel is opened again before its end, and takes no second run', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    const again = reopen()
    expect(said(again)).toBe(t('resources.liberer-en-cours.other', { count: 3 }))
    expect(again.querySelector('.rp-release')?.getAttribute('aria-busy')).toBe('true')
    await click(level(again, 'Fort'))
    expect(asked).toHaveLength(1)
    await settle(() => answer({ released: outcome() }))
    expect(said(again)).toBe('3 onglets mis en veille')
  })

  it('keeps the sentence until the person closes it, and « Masquer ce résultat » takes it away (and the « Annuler » that went with it)', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome({ slept: 2, refused: { unsent: 0, confirm: 0, other: 1, slow: 0 } }) }))
    await act(async () => void vi.advanceTimersByTime(10 * 60_000))
    const again = reopen()
    expect(said(again)).toContain('2 sur 3')
    await click(dismissButton(again)!)
    expect(said(again)).toBe('')
    expect(undoButton(again)).toBeNull()
    expect(said(reopen())).toBe('')
  })

  it('replaces the sentence at once when a new run is asked for', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome({ slept: 2, refused: { unsent: 0, confirm: 0, other: 1, slow: 0 } }) }))
    const again = reopen()
    await click(level(again, 'Fort'))
    expect(said(again)).toBe(t('resources.liberer-en-cours.other', { count: 5 }))
    expect(dismissButton(again)).toBeNull()
    await settle(() => answer({ released: outcome({ level: 'high', slept: 5 }) }))
    expect(said(again)).toBe('5 onglets mis en veille')
  })

  it('counts « Annuler » from the end of the run, also for a panel opened late: it is not offered again for fifteen more seconds', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    mounted?.unmount()
    mounted = null
    await act(async () => void vi.advanceTimersByTime(RELEASE_UNDO_MS + 1000))
    const late = reopen()
    expect(said(late)).toBe('3 onglets mis en veille')
    expect(undoButton(late)).toBeNull()
  })

  it('does not measure a gain long after the run: the total has moved for other reasons', async () => {
    const container = panel()
    await click(level(container, 'Moyen'))
    await settle(() => answer({ released: outcome() }))
    mounted?.unmount()
    mounted = null
    await act(async () => void vi.advanceTimersByTime(RELEASE_MEASURE_MS + 1000))
    const late = reopen()
    push({ ...REPORT, memoryMb: 100 })
    await act(async () => void vi.advanceTimersByTime(RELEASE_MEASURE_MS))
    expect(said(late)).toBe('3 onglets mis en veille')
  })
})

describe('a space that locks under the open panel', () => {
  it('takes every row off, those held under the pointer too, until the next figures', async () => {
    const container = panel()
    lock([])
    push(REPORT)
    await act(async () => void container.querySelector('[data-row]')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    lock(['space-1'])
    expect(container.textContent).not.toContain('Twitch')
    expect(container.textContent).not.toContain('twitch.example')
    const perso = [REPORT.tabs[1]!]
    push({ ...REPORT, tabs: perso, byCpu: { ...REPORT.byCpu, tabs: perso } })
    expect(container.textContent).toContain('Perso')
    expect(container.textContent).not.toContain('Twitch')
  })
})
