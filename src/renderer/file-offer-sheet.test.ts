import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @vitest-environment happy-dom
// The sheet of recent files in a document: nothing is selected to start with, nothing answers in the first half second, a click only selects,
// « Joindre », Return and a double click send, and a file that is gone stays listed with a word about it.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OFFER_ARM_MS, type FileOfferRow } from '@shared/file-offer'
import { click, mount, settle, type Mounted } from './dom.test-support'
import { FileOfferSheet } from './FileOfferSheet'
import { frenchSpaces } from '@shared/french-typography'

const fileOfferAnswer = vi.hoisted(() => vi.fn(async (_answer: unknown) => ({ ok: true }) as unknown))
vi.mock('./api', () => ({ api: () => ({ fileOfferAnswer, fileOfferThumbnail: async () => null }), useSnapshot: () => null }))

const rows: FileOfferRow[] = [
  { key: 0, name: 'shot.png', at: 0, source: 'capture', image: true },
  { key: 1, name: 'report.pdf', at: 0, source: 'download', image: false }
]
let mounted: Mounted | null = null
let now = 0
beforeEach(() => {
  now = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  fileOfferAnswer.mockClear()
  vi.restoreAllMocks()
})

function open(multiple = false) {
  mounted = mount(createElement(FileOfferSheet, { id: 'o1', host: 'a.example', multiple, rows }))
  const root = mounted.container
  const list = root.querySelector('ul')!
  const row = (key: number) => root.querySelector<HTMLElement>(`#file-offer-${key}`)!
  const attachButton = root.querySelector<HTMLButtonElement>('button[data-action="attach"]')!
  const press = (key: string) => act(() => void list.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
  const double = (key: number) => act(() => void row(key).dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true })))
  const arm = () => void (now += OFFER_ARM_MS)
  return { root, list, row, attachButton, press, double, arm }
}
const sent = () => fileOfferAnswer.mock.calls.map(([answer]) => answer)

describe('the sheet of recent files', () => {
  it('starts with nothing selected and the focus on the list, so that Return alone sends nothing', () => {
    const w = open()
    w.arm()
    expect(document.activeElement).toBe(w.list)
    w.press('Enter')
    expect(w.root.querySelector('[aria-selected="true"]')).toBeNull()
    expect(sent()).toEqual([])
  })

  it('selects on a click and sends only by « Joindre »', async () => {
    const w = open()
    w.arm()
    await click(w.row(1))
    expect(w.row(1).getAttribute('aria-selected')).toBe('true')
    expect(sent()).toEqual([])
    await click(w.attachButton)
    expect(sent()).toEqual([{ id: 'o1', action: 'attach', keys: [1] }])
  })

  it('takes no click, double click or key in the first half second', async () => {
    const w = open()
    await click(w.row(0))
    w.double(0)
    w.press('ArrowDown')
    w.press('Enter')
    await click(w.root.querySelector<HTMLButtonElement>('button[data-action="browse"]')!)
    expect(w.row(0).getAttribute('aria-selected')).toBe('false')
    expect(sent()).toEqual([])
  })

  it('sends with the arrows and Return, or with a double click', () => {
    const keys = open()
    keys.arm()
    keys.press('ArrowDown')
    keys.press('ArrowDown')
    keys.press('Enter')
    expect(sent()).toEqual([{ id: 'o1', action: 'attach', keys: [1] }])
    mounted?.unmount()
    const mouse = open()
    mouse.arm()
    mouse.double(0)
    expect(sent().at(-1)).toEqual({ id: 'o1', action: 'attach', keys: [0] })
  })

  it('ticks several files for a field that takes several, and says how many', async () => {
    const w = open(true)
    w.arm()
    await click(w.row(0))
    await click(w.row(1))
    expect(w.attachButton.textContent).toBe('Joindre 2 fichiers')
    await click(w.attachButton)
    expect(sent()).toEqual([{ id: 'o1', action: 'attach', keys: [0, 1] }])
  })

  it('keeps a file that is gone in the list, says so and no longer selects it', async () => {
    fileOfferAnswer.mockResolvedValueOnce({ ok: false, reason: 'gone', keys: [1] })
    const w = open()
    w.arm()
    await click(w.row(1))
    await settle(() => w.attachButton.click())
    expect(w.row(1).textContent).toContain('Fichier déplacé ou supprimé')
    expect(w.row(1).getAttribute('aria-disabled')).toBe('true')
    await click(w.row(1))
    expect(w.row(1).getAttribute('aria-selected')).toBe('false')
  })
})

describe('a long name of wide characters', () => {
  it('keeps the extension in a box that never shrinks', () => {
    const css = readFileSync(join(__dirname, 'file-offer.css'), 'utf8')
    expect(css).toContain('.file-offer-ext { flex: none; }')
    expect(css).toContain('.file-offer-stem { min-width: 0; overflow: hidden; text-overflow: ellipsis; }')
    expect(css).not.toContain('32px 1fr')
  })
})

describe('what a row says', () => {
  const list = (multiple: boolean, given: FileOfferRow[]) => {
    mounted = mount(createElement(FileOfferSheet, { id: 'o1', host: 'a.example', multiple, rows: given }))
    return mounted.container
  }

  it('says that nothing leaves before a choice, and that several files are possible when they are', () => {
    expect(list(false, rows).textContent).toContain('Rien ne part avant que vous choisissiez.')
    expect(list(false, rows).textContent).not.toContain('Plusieurs fichiers possibles.')
    mounted!.unmount()
    expect(list(true, rows).textContent).toContain('Plusieurs fichiers possibles. Rien ne part avant que vous choisissiez.')
  })

  it('gives the folder then the age, the type in a box, and all of it to a screen reader', () => {
    vi.spyOn(Date, 'now').mockReturnValue(120_000)
    const root = list(false, rows)
    expect(root.querySelector('#file-offer-1 .file-offer-about')!.textContent).toBe(frenchSpaces('Téléchargements · il y a 2 min'))
    expect(root.querySelector('#file-offer-1 .file-offer-picture')!.textContent).toBe('PDF')
    expect(root.querySelector('#file-offer-1 .file-offer-picture')!.getAttribute('data-family')).toBe('pdf')
    expect(root.querySelector('#file-offer-0')!.getAttribute('aria-label')).toBe(frenchSpaces('shot, image PNG, Captures, il y a 2 min'))
  })

  it('draws a file already gone greyed from the start, and never chooses it', async () => {
    const root = list(false, [rows[0]!, { ...rows[1]!, gone: true }])
    now += OFFER_ARM_MS
    const gone = root.querySelector<HTMLElement>('#file-offer-1')!
    expect(gone.getAttribute('aria-disabled')).toBe('true')
    expect(gone.textContent).toContain('Fichier déplacé ou supprimé')
    await click(gone)
    expect(gone.getAttribute('aria-selected')).toBe('false')
  })
})
