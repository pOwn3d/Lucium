// The lines and the foot of the command bar after the redesign (design handoff § 7): the filters ⇥ walks through, the lines that have a preview, the name
// of a space written only when it is another one, the three reminders of the foot, and the sentence under a search that no tab, bookmark or page answers.

import { describe, expect, it } from 'vitest'
import { BAR_FILTERS, nextBarFilter } from './command-bar-groups'
import { hasPreview } from './command-bar-preview'
import { FOOT_REMINDERS_MAX, footReminders, noLocalMatch, rowSpaceName, type FootContext } from './command-bar-rows'
import type { Candidate } from './command-bar-types'

const tab = { kind: 'tab', id: 'tab:1', label: 'Alpha', detail: '', tabId: 't1', url: 'https://exemple.org/' } as Candidate
const search = { kind: 'open', id: 'open', label: 'alpha', detail: '', url: 'https://moteur.test/?q=alpha', search: true } as Candidate

describe('the filters of the row under the field', () => {
  it('are « Tout », the tabs, the bookmarks, the history, the actions, in that order', () => {
    expect(BAR_FILTERS).toEqual([null, 'tabs', 'bookmarks', 'history', 'commands'])
  })

  it('follow one another with ⇥ and come back to « Tout » after the last', () => {
    expect(nextBarFilter(null)).toBe('tabs')
    expect(nextBarFilter('tabs')).toBe('bookmarks')
    expect(nextBarFilter('bookmarks')).toBe('history')
    expect(nextBarFilter('history')).toBe('commands')
    expect(nextBarFilter('commands')).toBeNull()
  })
})

describe('the lines that have a preview', () => {
  it('are the calculations and the pages: a tab, a typed address, a page of the history, a bookmark, a page to read later, an archived tab', () => {
    const lines = [
      { kind: 'calc', id: 'calc', label: '4', detail: '', copy: '4' },
      tab,
      { kind: 'open', id: 'open', label: 'exemple.org', detail: '', url: 'https://exemple.org/' },
      { kind: 'history', id: 'h', label: 'H', detail: '', url: 'https://exemple.org/h' },
      { kind: 'bookmark', id: 'b', label: 'B', detail: '', bookmarkId: 'b1' },
      { kind: 'readlater', id: 'r', label: 'R', detail: '', readLaterId: 'r1' },
      { kind: 'archived', id: 'a', label: 'A', detail: '', archivedId: 'a1' }
    ] as Candidate[]
    for (const line of lines) expect(hasPreview(line), line.kind).toBe(true)
  })

  it('are not the searches, the suggestions, the actions or the spaces: the column stays away', () => {
    const lines = [
      search,
      { kind: 'open', id: 'open:site', label: 'yt lofi', detail: '', url: 'https://youtube.test/' },
      { kind: 'open', id: 'open:bang', label: '!w foo', detail: '', url: 'https://wiki.test/' },
      { kind: 'suggestion', id: 's', label: 'alpha beta', detail: '', query: 'alpha beta' },
      { kind: 'site-search', id: 'ss', label: 'YouTube', detail: '', keyword: 'yt' },
      { kind: 'action', id: 'a', label: 'Réglages', detail: '', action: 'settings' },
      { kind: 'space', id: 'sp', label: 'Perso', detail: '', spaceId: 'sp1', emoji: '🏠' }
    ] as Candidate[]
    for (const line of lines) expect(hasPreview(line), `${line.kind} ${line.id}`).toBe(false)
    expect(hasPreview(undefined)).toBe(false)
  })
})

describe('the space written on the line of a tab', () => {
  const state = {
    activeSpaceId: 'a',
    spaces: [{ id: 'a', name: 'Perso' }, { id: 'b', name: 'Travail' }],
    tabs: [{ id: 't1', spaceId: 'b' }, { id: 't2', spaceId: 'a' }]
  } as unknown as Parameters<typeof rowSpaceName>[1]

  it('is its name, without an emoji, when the tab lives in another space than the one on screen', () => {
    expect(rowSpaceName(tab, state)).toBe('Travail')
  })

  it('is nothing for a tab of the space on screen, for a line that is not a tab, and for a window with one space', () => {
    expect(rowSpaceName({ ...tab, tabId: 't2' } as Candidate, state)).toBeNull()
    expect(rowSpaceName(search, state)).toBeNull()
    expect(rowSpaceName(tab, { ...state, spaces: state.spaces.slice(0, 1) })).toBeNull()
    expect(rowSpaceName({ ...tab, tabId: 'gone' } as Candidate, state)).toBeNull()
  })
})

describe('the foot of the card', () => {
  const plain: FootContext = { split: false, privateLine: false, addressWithTab: false, elsewhere: false, onTab: false, newTab: true }

  it('says three reminders at most, whatever the context', () => {
    for (const split of [false, true]) {
      for (const privateLine of [false, true]) {
        for (const addressWithTab of [false, true]) {
          for (const elsewhere of [false, true]) {
            for (const onTab of [false, true]) {
              expect(footReminders({ split, privateLine, addressWithTab, elsewhere, onTab, newTab: true }).length).toBeLessThanOrEqual(FOOT_REMINDERS_MAX)
            }
          }
        }
      }
    }
  })

  it('is « ↵ ouvrir · ⌘↵ nouvel onglet · ⇥ filtre suivant » on an ordinary line', () => {
    expect(footReminders(plain)).toEqual(['open', 'new-tab', 'next-filter'])
  })

  it('says what ⌘↵ does on a tab: a copy here, or « Ouvrir ici » when the tab is in another space', () => {
    expect(footReminders({ ...plain, onTab: true, newTab: false })).toEqual(['open', 'open-copy', 'next-filter'])
    expect(footReminders({ ...plain, onTab: true, elsewhere: true, newTab: false })).toEqual(['open', 'open-here', 'next-filter'])
  })

  it('offers the tab already open when the address typed is held by one', () => {
    expect(footReminders({ ...plain, addressWithTab: true })).toEqual(['new-tab', 'join-tab', 'next-filter'])
  })

  it('opens at the right in a split view, and in a private tab for a private line, and ends with Esc where there is no filter to walk', () => {
    expect(footReminders({ ...plain, split: true })).toEqual(['open-right', 'close'])
    expect(footReminders({ ...plain, split: true, elsewhere: true })).toEqual(['open-right', 'open-here', 'close'])
    expect(footReminders({ ...plain, privateLine: true })).toEqual(['open-private', 'next-filter', 'close'])
  })
})

describe('the sentence under a search nothing of the bar answers', () => {
  it('is said when words are typed, the bar offers to search the web for them, and no tab, bookmark, page of the history, page to read later or archived tab is listed', () => {
    expect(noLocalMatch('zzzz', [search])).toBe(true)
    expect(noLocalMatch('zzzz', [search, { kind: 'action', id: 'a', label: 'Réglages', detail: '', action: 'settings' } as Candidate])).toBe(true)
  })

  it('is not said for an address (a page, not a search), nor with nothing to show, nor while nothing is typed, nor when a line of the bar answers', () => {
    expect(noLocalMatch('exemple.org', [{ kind: 'open', id: 'open', label: 'exemple.org', detail: '', url: 'https://exemple.org/' } as Candidate])).toBe(false)
    expect(noLocalMatch('zzzz', [])).toBe(false)
    expect(noLocalMatch('', [search])).toBe(false)
    expect(noLocalMatch('   ', [search])).toBe(false)
    expect(noLocalMatch('alpha', [search, tab])).toBe(false)
    expect(noLocalMatch('alpha', [{ kind: 'history', id: 'h', label: 'H', detail: '', url: 'https://exemple.org/h' } as Candidate])).toBe(false)
  })
})
