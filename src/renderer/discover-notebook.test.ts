// @vitest-environment happy-dom
// The marks and the notebook drawn in « Découvrir Lucium » (DiscoverMarks.tsx, DiscoverNotebook.tsx): nothing of them while the switch is off; on, the
// buttons that try a function mark it, « Je connais » is a named box, the filters keep a ticked card until they change, « Oublier » asks first, and the
// notebook says each family in words, announces a discovery and gives a title when a family is complete. Its stylesheet cuts the stamp for less motion.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pairRatio, tokenValues, type Scheme } from '@shared/design-tokens'
import { ALL_DISCOVER_ENTRIES, discoverName } from '@shared/discover'
import { NOTEBOOK_FAMILIES } from '@shared/discover-marks'
import { frenchSpaces } from '@shared/french-typography'
import { setLanguage } from '@shared/i18n'
import { defaultSettings, type Settings, type SidebarState } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import sheet from './discover-notebook.css?raw'
import tokensCss from './tokens.css?raw'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, asked: [] as Array<[string, unknown[]]> }))
vi.mock('./api', () => {
  const act = new Proxy({}, { get: (_target, name: string) => (...args: unknown[]) => void holder.asked.push([name, args]) })
  return { api: () => act, useSnapshot: () => holder.snapshot }
})

import { Discover } from './Discover'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let host: HTMLElement

function show(settings: Partial<Settings> = {}, platform = 'darwin'): void {
  const state: SidebarState = { ...createInitialState({ now: 0, newId: () => 'x' }), settings: { ...defaultSettings(), ...settings } }
  holder.snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, platform }
  act(() => root.render(createElement(Discover)))
}

beforeEach(() => {
  setLanguage('fr')
  holder.asked = []
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const nameOf = (id: string): string => discoverName(ALL_DISCOVER_ENTRIES.find((entry) => entry.id === id)!)
const card = (id: string): HTMLElement => [...host.querySelectorAll<HTMLElement>('article.dv-card')].find((el) => el.querySelector('h4')?.textContent === nameOf(id))!
const fiche = (id: string): HTMLElement => [...host.querySelectorAll<HTMLElement>('.dvn-card')].find((el) => el.querySelector('h4')?.textContent === nameOf(id))!
const button = (within: ParentNode, label: string): HTMLButtonElement | undefined => [...within.querySelectorAll('button')].find((b) => b.textContent === label)
const click = (el: Element | undefined | null): void => void act(() => (el as HTMLElement).click())
const patches = (): Array<Record<string, unknown>> =>
  holder.asked.filter(([name]) => name === 'dispatch').map(([, args]) => (args[0] as { patch: Record<string, unknown> }).patch)
const known = (within: ParentNode): HTMLInputElement => within.querySelector<HTMLInputElement>('.dv-known input')!
const statuses = (): string[] => [...host.querySelectorAll('[role="status"]')].map((el) => el.textContent ?? '')

describe('a change of view', () => {
  it('starts at the top, whichever scrolls: the list, or the whole panel on a short window', () => {
    show({ discoverMarks: true })
    for (const name of ['Mon carnet', 'Toutes les fonctions']) {
      const scrollers = ['.dv', '.dv-body'].map((selector) => host.querySelector<HTMLElement>(selector)!)
      for (const scroller of scrollers) scroller.scrollTop = 440
      click(button(host, name))
      expect(scrollers.map((scroller) => scroller.scrollTop), name).toEqual([0, 0])
    }
  })
})

describe('with the switch off', () => {
  it('shows no mark, box, filter, view or « Oublier », even over a file that still holds marks', () => {
    show({ discoverSeen: ['capture'] })
    expect(host.querySelector('.dv-mark, .dv-known, .dv-forget, .dvn')).toBeNull()
    expect(button(host, 'Mon carnet')).toBeUndefined()
    expect(button(host, 'Déjà vues')).toBeUndefined()
  })

  it('« Essayer » notes nothing', () => {
    show()
    click(button(card('capture'), 'Essayer'))
    expect(patches()).toEqual([])
  })

  it('is turned on by the box of the panel', () => {
    show()
    click(host.querySelector('.dv-marks-switch input'))
    expect(patches()).toEqual([{ discoverMarks: true }])
  })
})

describe('the marks on the cards', () => {
  it('« Essayer » marks the card; « Régler » does not', () => {
    show({ discoverMarks: true })
    click(button(card('capture'), 'Régler'))
    expect(patches()).toEqual([])
    click(button(card('capture'), 'Essayer'))
    expect(patches()).toEqual([{ discoverSeen: ['capture'] }])
  })

  it('says the mark in words, and « Je connais » is a box named with the function', () => {
    show({ discoverMarks: true, discoverSeen: ['capture', 'spaces:known'] })
    expect(card('capture').querySelector('.dv-mark')?.textContent).toBe('✓ Essayée')
    expect(card('spaces').querySelector('.dv-mark')?.textContent).toBe('✓ Connue')
    expect(known(card('spaces')).checked).toBe(true)
    expect(known(card('capture')).getAttribute('aria-label')).toBe(frenchSpaces(`Je connais : ${nameOf('capture')}`))
    click(known(card('capture')))
    expect(patches()).toEqual([{ discoverSeen: ['spaces:known', 'capture:known'] }])
  })

  it('keeps a card ticked under « Pas encore vues » until the filter changes', () => {
    show({ discoverMarks: true, discoverSeen: ['spaces'] })
    click(button(host, 'Pas encore vues'))
    expect(card('spaces')).toBeUndefined()
    show({ discoverMarks: true, discoverSeen: ['spaces', 'capture:known'] })
    expect(card('capture')).toBeDefined()
    click(button(host, 'Déjà vues'))
    expect(host.querySelectorAll('article.dv-card')).toHaveLength(2)
  })

  it('« Oublier mes repères » asks first, with the focus on « Annuler », then empties the list and says so', () => {
    show({ discoverMarks: true, discoverSeen: ['capture'] })
    click(button(host, 'Oublier mes repères'))
    expect(patches()).toEqual([])
    expect(document.activeElement?.textContent).toBe('Annuler')
    click(button(host, 'Oui, oublier'))
    expect(patches()).toEqual([{ discoverSeen: [] }])
    expect(statuses()).toContain('Repères oubliés. Le carnet est vide.')
  })
})

describe('the notebook', () => {
  const [fast] = NOTEBOOK_FAMILIES
  const open = (settings: Partial<Settings> = {}): void => {
    show({ discoverMarks: true, ...settings })
    click(button(host, 'Mon carnet'))
  }

  it('shows six families in words, five cards with name and path even when not found, and says when it is empty', () => {
    open()
    expect([...host.querySelectorAll('.dvn-family span:not(.dvn-gauge)')].map((el) => el.textContent)).toEqual(Array(6).fill('0 sur 5'))
    expect(host.querySelectorAll('.dvn-card.unfound')).toHaveLength(5)
    for (const el of host.querySelectorAll('.dvn-card')) {
      expect(el.querySelector('h4')?.textContent).toBeTruthy()
      expect(el.textContent).toContain('Où')
      expect(el.textContent).toContain('À découvrir')
    }
    expect(host.textContent).toContain('Votre carnet est vide.')
    expect(host.textContent).not.toMatch(/sur (30|\d{3})/)
  })

  it('announces a card ticked « Je connais »', () => {
    open()
    click(known(fiche('command-bar')))
    expect(patches()).toEqual([{ discoverSeen: ['command-bar:known'] }])
    expect(statuses()).toContain(frenchSpaces(`Fiche découverte : ${nameOf('command-bar')}. 1 sur 5.`))
  })

  it('gives the title of a family once its last card is found, and announces it', () => {
    open({ discoverSeen: fast!.cards.slice(1) as string[] })
    expect(host.querySelector('.dvn-title.won')).toBeNull()
    click(known(fiche(fast!.cards[0]!)))
    expect(statuses()).toContain(frenchSpaces('Famille complétée. Titre obtenu : Main rapide.'))
    show({ discoverMarks: true, discoverSeen: [...fast!.cards] })
    expect(host.querySelector('.dvn-title.won')?.textContent).toContain('Main rapide')
    expect(host.querySelector('.dvn-family[aria-pressed="true"]')?.textContent).toContain('✓ Main rapide')
  })

  it('« Essayer » marks the card, and the stamp plays when the notebook comes back', () => {
    open()
    click(button(fiche('command-bar'), 'Essayer'))
    expect(patches()).toEqual([{ discoverSeen: ['command-bar'] }])
    show({ discoverMarks: true, discoverSeen: ['command-bar'] })
    expect(fiche('command-bar').classList.contains('pop')).toBe(true)
  })

  it('« Vider mon carnet » asks, then empties the same list', () => {
    open({ discoverSeen: ['command-bar'] })
    click(button(host, 'Vider mon carnet'))
    click(button(host, 'Oui, oublier'))
    expect(patches()).toEqual([{ discoverSeen: [] }])
  })
})

describe('the same on the three systems', () => {
  it.each(['darwin', 'win32', 'linux'])('%s: the same switch, marks, filters and six families of five cards', (platform) => {
    show({}, platform)
    expect(host.querySelector('.dv-marks-switch input')).not.toBeNull()
    expect(host.querySelector('.dv-known')).toBeNull()
    show({ discoverMarks: true, discoverSeen: ['capture'] }, platform)
    expect(card('capture').querySelector('.dv-mark')?.textContent).toBe('✓ Essayée')
    expect(button(host, 'Pas encore vues')).toBeDefined()
    click(button(host, 'Mon carnet'))
    for (const family of host.querySelectorAll('.dvn-family')) {
      click(family)
      expect(host.querySelectorAll('.dvn-card'), family.textContent ?? '').toHaveLength(5)
    }
  })
})

describe('the look of the notebook', () => {
  const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '')

  it('cuts its one animation for less motion, of the system and of Lucium', () => {
    expect(code.match(/@keyframes/g)).toHaveLength(1)
    expect(code).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.dvn-card\.pop, \.dvn-title\.pop \{ animation: none; \}/)
    expect(code).toMatch(/:root\[data-motion='reduce'\] \.dvn-card\.pop,\s*:root\[data-motion='reduce'\] \.dvn-title\.pop \{ animation: none; \}/)
  })

  it('draws pairs of colours that reach 4,5 : 1 for text and 3 : 1 for contours and gauges, in both schemes, at every hue', () => {
    const pairs = [
      ['text', 'surface', 4.5], ['text-2', 'surface', 4.5], ['text', 'accent-soft', 4.5], ['text-2', 'accent-soft', 4.5], ['on-accent', 'accent', 4.5], ['text-2', 'surface-2', 4.5],
      ['text-3', 'surface', 3], ['text-3', 'surface-3', 3], ['text-3', 'surface-2', 3], ['accent', 'surface', 3], ['accent', 'surface-2', 3], ['accent', 'accent-soft', 3]
    ] as const
    const low: string[] = []
    const table: Record<string, number> = {}
    for (const scheme of ['light', 'dark'] as const satisfies readonly Scheme[]) {
      for (let hue = 0; hue < 360; hue += 1) {
        const values = tokenValues(tokensCss, { scheme, hue })
        for (const [fg, bg, min] of pairs) {
          const ratio = pairRatio(values, { fg: `var(--${fg})`, bg: `var(--${bg})`, min, use: '' }, scheme)
          const key = `${scheme} ${fg}/${bg} (${min})`
          table[key] = Math.min(table[key] ?? 99, Math.round(ratio * 100) / 100)
          if (ratio < min) low.push(`${key} hue ${hue}: ${ratio.toFixed(2)}`)
        }
      }
    }
    if (process.env['LUCIUM_PRINT_CONTRAST']) process.stdout.write(`${JSON.stringify(table, null, 1)}\n`)
    expect(low.slice(0, 8)).toEqual([])
  }, 30_000)

  it('never takes a focus ring away', () => {
    expect(code).not.toMatch(/outline\s*:\s*(none|0)/)
  })
})
