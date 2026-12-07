import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listedInPrivateMode, privatePageOf, refusedInPrivate } from './command-bar-private'
import type { Candidate } from './command-bar-types'
import { setLanguage } from './i18n'
import { shortcutSheet } from './shortcut-help'

beforeEach(() => setLanguage('fr'))
afterEach(() => setLanguage('fr'))

const state = { archive: [{ id: 'a', url: 'https://a.test/' }], readLater: [{ id: 'r', url: 'https://r.test/' }], bookmarks: [{ id: 'b', url: 'https://b.test/' }] } as never
const line = (kind: string, more: object = {}): Candidate => ({ kind, id: kind, label: kind, detail: '', ...more }) as never

describe('the page of a line, for a private tab', () => {
  it('is found for every line that has one, the archive, the reading list and the bookmarks included', () => {
    expect(privatePageOf(line('archived', { archivedId: 'a' }), state)).toBe('https://a.test/')
    expect(privatePageOf(line('readlater', { readLaterId: 'r' }), state)).toBe('https://r.test/')
    expect(privatePageOf(line('bookmark', { bookmarkId: 'b' }), state)).toBe('https://b.test/')
    expect(privatePageOf(line('suggestion', { query: 'mots' }), state)).toBe('mots')
  })

  it('is none for a page that is no web page, which would be searched for', () => {
    for (const url of ['view-source:https://s.test/', 'lucium-ui://extensions/', 'https:s.test', 'data:text/html,x']) {
      for (const kind of ['tab', 'history', 'open']) expect(privatePageOf(line(kind, { url }), state), url).toBeNull()
      expect(refusedInPrivate(line('tab', { url }), state), url).toBe(true)
    }
    expect(privatePageOf(line('suggestion', { query: 'view-source:https://s.test/' }), state)).toBeNull()
    expect(refusedInPrivate(line('action'), state)).toBe(false)
  })

  it('is none for a command, a space or a window', () => {
    for (const kind of ['action', 'space', 'window', 'site-search', 'calc', 'pane']) expect(privatePageOf(line(kind), state), kind).toBeNull()
  })

  it('leaves out of the mode the lines that open a page which cannot be private', () => {
    for (const kind of ['session', 'container', 'workview', 'omnibox', 'webpanel']) expect(listedInPrivateMode(line(kind)), kind).toBe(false)
    for (const kind of ['open', 'history', 'tab', 'action']) expect(listedInPrivateMode(line(kind)), kind).toBe(true)
  })
})

describe('⇧⌘↩ in the sheet of the shortcuts', () => {
  const settings = { tabSearch: true, shortcutHelp: true, tabCycleRecent: true, notes: true }
  const keys = (privateTabs: boolean, platform: 'darwin' | 'win32' | 'linux'): string[] => shortcutSheet({}, { ...settings, privateTabs }, platform).groups.flatMap((group) => group.rows.flatMap((row) => row.keys))

  it('is listed as each system writes it, and not where private tabs are not offered', () => {
    expect(keys(true, 'darwin')).toContain('⇧⌘↵')
    for (const platform of ['win32', 'linux'] as const) expect(keys(true, platform)).toContain('Ctrl+Maj+Entrée')
    expect(keys(false, 'darwin')).not.toContain('⇧⌘↵')
  })
})
