// The file library in a DOM, its bridge recorded (no window): its states, its filters, and what each row asks for.
// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { LibraryEntry, LibraryReply, LibraryView } from '@shared/file-library'
import { createInitialState } from '@shared/sidebar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, api: { fileLibrary: vi.fn(), closeOverlay: vi.fn(), openOverlay: vi.fn() } }))
vi.mock('./api', () => ({ api: () => holder.api, useSnapshot: () => holder.snapshot }))

import { FileLibrary } from './FileLibrary'
import { DownloadsPanel } from './Panels'

const entry = (kind: LibraryEntry['kind'], name: string): LibraryEntry => ({ id: `${kind}:/d/${name}`, kind, name, folder: 'd', at: 0, bytes: kind === 'export' ? null : 2048 })
const reply = (view: Partial<LibraryView> = {}, patch: Partial<LibraryReply> = {}): LibraryReply => ({ ok: true, view: { entries: [], total: 0, capturesUnreadable: false, ...view }, ...patch })
const three = [entry('download', 'rapport.pdf'), entry('capture', 'capture-1.png'), entry('export', 'signets.html')]

let host: HTMLElement
let root: Root
const render = async (element = createElement(FileLibrary)) => act(async () => root.render(element))
const rows = () => [...host.querySelectorAll('.lp-row:not(.lp-skeleton .lp-row) .lp-title')].map((el) => el.textContent)
const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === text || b.getAttribute('aria-label')?.replace(/\s/g, ' ') === text)!
const click = async (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  holder.snapshot = { state: createInitialState({ now: 1, newId: () => 'id' }), downloads: [], platform: 'darwin' }
  holder.api.fileLibrary.mockReset()
  holder.api.openOverlay.mockReset()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the file library', () => {
  it('lists the three kinds, says each, filters by kind and asks by id', async () => {
    holder.api.fileLibrary.mockResolvedValue(reply({ entries: three, total: 3 }))
    await render()
    expect(rows()).toEqual(['rapport.pdf', 'capture-1.png', 'signets.html'])
    expect([...host.querySelectorAll('.lp-sub')].map((el) => el.textContent?.split(' · ')[0])).toEqual(['Téléchargements', 'Captures', 'Exports'])
    await click(host.querySelector('.lp-main')!)
    await click(button('Afficher dans le Finder : capture-1.png'))
    expect(holder.api.fileLibrary.mock.calls.slice(1)).toEqual([[{ action: 'open', id: 'download:/d/rapport.pdf' }], [{ action: 'reveal', id: 'capture:/d/capture-1.png' }]])
    await click(button('Captures'))
    expect(rows()).toEqual(['capture-1.png'])
    expect(button('Captures').getAttribute('aria-checked')).toBe('true')
  })

  it('says the whole of a row in its tooltip: name, kind, folder, date and size', async () => {
    holder.api.fileLibrary.mockResolvedValue(reply({ entries: [entry('download', 'rapport.pdf'), entry('export', 'signets.html')], total: 2 }))
    await render()
    const [withSize, without] = [...host.querySelectorAll<HTMLElement>('.lp-main')].map((el) => el.title)
    // The row says the kind, the size, the date and then the folder; its tooltip has the same, the folder after the name.
    const subtitle = host.querySelector('.lp-sub')!.textContent
    expect(subtitle).toMatch(/ · d$/)
    expect(withSize).toBe(`rapport.pdf · d · ${subtitle!.replace(/ · d$/, '')}`)
    expect(without).toMatch(/^signets\.html · d · Exports · /)
  })

  it('keeps its note short in every language', () => {
    for (const language of ['fr', 'en', 'es'] as const) {
      setLanguage(language)
      expect(t('file-library.ce-que-la-liste-contient').length, language).toBeLessThanOrEqual(120)
    }
    setLanguage('fr')
  })

  it('puts the size under the name, and lets the name wrap, when the list is narrow', () => {
    const css = readFileSync('src/renderer/file-library.css', 'utf8')
    expect(css).toMatch(/\.filelibrary \.lp-body \{ container-type: inline-size; \}/)
    const narrow = /@container \(max-width: 420px\) \{([\s\S]*?)\n\}/.exec(css)![1]!
    expect(narrow).toMatch(/\.filelibrary \.lp-row \{ display: grid;/)
    expect(narrow).toMatch(/\.filelibrary \.lp-meta \{ grid-area: 2 \/ 1;/)
    expect(narrow).toMatch(/\.filelibrary \.lp-title \{ white-space: normal; overflow-wrap: anywhere; \}/)
  })

  it('says it is loading, then that there is nothing yet', async () => {
    let answer!: (value: LibraryReply) => void
    holder.api.fileLibrary.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await render()
    expect(host.querySelector('[role="dialog"]')!.getAttribute('aria-busy')).toBe('true')
    await act(async () => answer(reply()))
    expect(host.textContent).toContain('Aucun fichier')
  })

  it('says what could not be done', async () => {
    holder.api.fileLibrary.mockResolvedValueOnce(reply({ entries: three, total: 3, capturesUnreadable: true })).mockResolvedValue(reply({ entries: three, total: 3 }, { ok: false, message: 'Refusé.' }))
    await render()
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('Le dossier des captures n’a pas pu être lu')
    await click(host.querySelector('.lp-main')!)
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Refusé.')
  })

  it('offers to retry when the list cannot be asked', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    holder.api.fileLibrary.mockRejectedValueOnce(new Error('gone')).mockResolvedValue(reply({ entries: three, total: 3 }))
    await render()
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('n’a pas pu être lue')
    expect(log).toHaveBeenCalled()
    await click(button('Réessayer'))
    expect(rows()).toHaveLength(3)
    log.mockRestore()
  })
})

describe('the way in from the downloads', () => {
  it('is a link of the panel, absent in a private window', async () => {
    await render(createElement(DownloadsPanel))
    await click(button('Bibliothèque de fichiers'))
    expect(holder.api.openOverlay).toHaveBeenCalledWith({ panel: 'filelibrary' })
    holder.snapshot = { ...(holder.snapshot as object), private: true }
    await render(createElement(DownloadsPanel))
    expect(button('Bibliothèque de fichiers')).toBeUndefined()
  })
})
