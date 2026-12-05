// Notes tied to a site, and the reminder of a page that opens.

import { describe, expect, it, vi } from 'vitest'
import { cleanNoteLink, editorLinkChoices, noteSiteHost, notesContext, notesSections, parseNotesFile, parseNotesRequest, siteReminder, type Note } from './notes'

const note: Note = { id: 'a', text: 'Penser au code', createdAt: 1, updatedAt: 1, link: { kind: 'site', host: 'example.com' } }
const onPage = (url: string, priv = false) => notesSections([note], notesContext(null, { url, private: priv })).page

describe('a note tied to a site', () => {
  it('is of every page of its exact host, http or https, whatever the port, and of no other', () => {
    for (const url of ['https://example.com/a', 'http://example.com/', 'https://EXAMPLE.com:8443/b?q=1']) expect(onPage(url), url).toEqual([note])
    for (const url of ['https://www.example.com/', 'https://other.com/', 'https://sub.example.com/', 'file:///example.com']) expect(onPage(url), url).toEqual([])
    expect(onPage('https://example.com/', true)).toEqual([])
  })

  it('keeps a host only, as the address parser writes it', () => {
    expect(cleanNoteLink({ kind: 'site', host: 'Example.com' })).toEqual({ kind: 'site', host: 'example.com' })
    for (const host of ['', 'example.com:80', 'a/b', 'user@example.com', 'example.com/', 'a b', 5]) expect(cleanNoteLink({ kind: 'site', host }), String(host)).toBeNull()
    expect(parseNotesRequest({ kind: 'create', text: 'x', link: { kind: 'site', host: 'example.com' } })).toMatchObject({ link: { kind: 'site', host: 'example.com' } })
    expect(parseNotesRequest({ kind: 'create', text: 'x', link: { kind: 'site', host: 'a/b' } })).toBeNull()
    expect(noteSiteHost('about:blank')).toBeNull()
  })

  it('is offered by the editor after the page, once', () => {
    const context = { pageUrl: 'https://example.com/a', spaceId: 's1' }
    expect(editorLinkChoices(undefined, context).map((choice) => choice?.kind ?? null)).toEqual(['page', 'site', 'space', null])
    expect(editorLinkChoices(note.link, context).map((choice) => choice?.kind ?? null)).toEqual(['site', 'page', 'space', null])
    expect(editorLinkChoices(undefined, { pageUrl: null, spaceId: null })).toEqual([null])
  })

  it('is read from a file of version 2, captures included; a version 1 file is read as it is', () => {
    const held = { ...note, captures: ['c1'] }
    expect(parseNotesFile(JSON.stringify({ version: 2, notes: [held] }))).toEqual({ notes: [held], dropped: 0 })
    const old = { id: 'a', text: 'x', createdAt: 1, updatedAt: 1, link: { kind: 'page', url: 'https://example.com/' } }
    expect(parseNotesFile(JSON.stringify({ version: 1, notes: [old] }))).toEqual({ notes: [old], dropped: 0 })
    for (const captures of [['../x'], ['a', 'a'], ['1', '2', '3', '4', '5', '6'], 'c1']) {
      expect(parseNotesFile(JSON.stringify({ version: 2, notes: [{ ...note, captures }] })).dropped, JSON.stringify(captures)).toBe(1)
    }
  })
})

describe('the reminder of a page that opens', () => {
  const ask = (over: Partial<Parameters<typeof siteReminder>[0]> = {}) => {
    const read = vi.fn(() => [note])
    const reminder = siteReminder({ settings: { notes: true, notesSiteReminder: true }, privateWindow: false, tab: { url: 'https://example.com/a' }, reminded: new Set(), read, ...over })
    return { reminder, read }
  }

  it('says the site and how many notes are tied to it', () => {
    expect(ask().reminder).toEqual({ host: 'example.com', count: 1 })
  })

  it('does not come for a site without a note of its own', () => {
    expect(ask({ tab: { url: 'https://www.example.com/' } }).reminder).toBeNull()
    expect(ask({ read: () => [{ ...note, link: { kind: 'page', url: 'https://example.com/a' } }] }).reminder).toBeNull()
  })

  it('never comes, and reads nothing, in a private window or tab, with a switch off, or for a site already reminded of', () => {
    for (const over of [{ privateWindow: true }, { tab: { url: 'https://example.com/', private: true } }, { settings: { notes: true, notesSiteReminder: false } }, { settings: { notes: false, notesSiteReminder: true } }, { reminded: new Set(['example.com']) }, { tab: { url: 'about:blank' } }]) {
      const { reminder, read } = ask(over)
      expect(reminder, JSON.stringify(over)).toBeNull()
      expect(read).not.toHaveBeenCalled()
    }
  })
})
