import { describe, expect, it } from 'vitest'
import { defaultSettings, type Settings, type SidebarState, type TabItem } from './model'
import { createInitialState } from './sidebar-state'
import { isShortcutUrl, parseShortcutRequest, shortcutReplyId, shortcutReplyName, shortcutSpace, shortcutTabs, SHORTCUT_TABS_MAX } from './shortcuts'

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const request = (rest: string): string => `lucium://shortcut?reply=${ID}&${rest}`

describe('a request of the Shortcuts actions', () => {
  it('is an address of its own host, and nothing else', () => {
    expect(isShortcutUrl(request('action=tabs'))).toBe(true)
    expect(isShortcutUrl('LUCIUM://Shortcut?reply=x')).toBe(true)
    expect(isShortcutUrl('lucium://new-tab')).toBe(false)
    expect(isShortcutUrl('lucium://shortcuts')).toBe(false)
    expect(isShortcutUrl('https://shortcut/')).toBe(false)
  })

  it('is answered on a pasteboard the application names itself, after a random number', () => {
    expect(shortcutReplyId(request('action=tabs'))).toBe(ID)
    expect(shortcutReplyName(ID)).toBe(`app.lucium.browser.shortcuts.${ID}`)
    for (const bad of ['general', '../x', ID.toUpperCase(), `${ID}x`, '']) {
      expect(shortcutReplyId(`lucium://shortcut?reply=${encodeURIComponent(bad)}&action=tabs`), bad).toBeNull()
    }
    expect(shortcutReplyId(`lucium://shortcut?reply=${ID}&reply=${ID}&action=tabs`)).toBeNull()
    expect(shortcutReplyId('lucium://shortcut?action=tabs')).toBeNull()
    expect(shortcutReplyId(`lucium://open?reply=${ID}`)).toBeNull()
  })

  it('takes the three actions, each with its parameters', () => {
    expect(parseShortcutRequest(request('action=new-tab'))).toEqual({ action: 'new-tab' })
    expect(parseShortcutRequest(request('action=tabs'))).toEqual({ action: 'tabs' })
    expect(parseShortcutRequest(request(`action=open&url=${encodeURIComponent('https://example.com/a?q=1+2')}`))).toEqual({ action: 'open', url: 'https://example.com/a?q=1+2' })
  })

  it('refuses anything else', () => {
    for (const rest of [
      'action=erase',
      'action=tabs&url=https%3A%2F%2Fexample.com',
      'action=open',
      'action=open&url=file%3A%2F%2F%2Fetc%2Fpasswd',
      'action=open&url=javascript%3Aalert(1)',
      'action=open&url=https%3A%2F%2Fme%3Apw%40example.com%2F',
      'action=new-tab&extra=1',
      'action=tabs&action=tabs',
      'action=tabs#x'
    ]) {
      expect(parseShortcutRequest(request(rest)), rest).toBeNull()
    }
    expect(parseShortcutRequest(`lucium://me@shortcut?reply=${ID}&action=tabs`)).toBeNull()
    expect(parseShortcutRequest(`lucium://shortcut:80?reply=${ID}&action=tabs`)).toBeNull()
    expect(parseShortcutRequest(`lucium://shortcut/x?reply=${ID}&action=tabs`)).toBeNull()
    expect(parseShortcutRequest(request(`action=open&url=https%3A%2F%2Fexample.com%2F${'a'.repeat(9000)}`))).toBeNull()
  })
})

let ids = 0
const base = createInitialState({ newId: () => `id-${++ids}`, now: 0 })
const perso = base.spaces[0]!
const secret = { ...perso, id: 'secret', name: 'Secret' }
const tab = (id: string, extra: Partial<TabItem> = {}): TabItem => ({ id, spaceId: perso.id, url: `https://${id}.example/page`, title: `Title ${id}`, pinned: false, createdAt: 0, lastActiveAt: 0, ...extra })
const state = (tabs: TabItem[], settings: Partial<Settings> = {}): SidebarState => ({ ...base, spaces: [perso, secret], settings: { ...defaultSettings(), ...settings }, tabs })

describe('the space a Focus filter names', () => {
  it('is read from the request, trimmed, and nothing else passes', () => {
    expect(parseShortcutRequest(request('action=focus&space=%20Travail%20'))).toEqual({ action: 'focus', space: 'Travail' })
    for (const rest of ['action=focus', 'action=focus&space=%20', 'action=focus&space=a&space=b', 'action=focus&space=a&url=https%3A%2F%2Fexample.com', 'action=tabs&space=a']) {
      expect(parseShortcutRequest(request(rest)), rest).toBeNull()
    }
  })

  it('matches whatever the case or the form of an accent, and takes the first of two', () => {
    const spaces = [{ id: 'a', name: 'Études' }, { id: 'b', name: 'études' }]
    expect(shortcutSpace(spaces, 'E\u0301TUDES')).toBe('a')
    expect(shortcutSpace(spaces, 'Etude')).toBeNull()
  })
})

describe('the tabs that may be read', () => {
  it('gives the title and the address of each, the name the person chose first', () => {
    expect(shortcutTabs(state([tab('a'), tab('b', { customTitle: 'Mine', pinned: true })]))).toEqual([
      { id: 'a', title: 'Title a', url: 'https://a.example/page' },
      { id: 'b', title: 'Mine', url: 'https://b.example/page' }
    ])
  })

  it('never gives a private tab', () => {
    expect(shortcutTabs(state([tab('a', { private: true })]))).toEqual([])
  })

  it('never gives a tab of a space set to be locked, unlocked or not', () => {
    const tabs = [tab('s', { spaceId: 'secret' })]
    expect(shortcutTabs(state(tabs, { lockEnabled: true, lockedSpaces: ['secret'] }))).toEqual([])
    expect(shortcutTabs(state(tabs, { lockEnabled: false, lockedSpaces: ['secret'] }))).toHaveLength(1)
  })

  it('leaves out a tab of no known space, and what is not a page of the web', () => {
    expect(shortcutTabs(state([tab('o', { spaceId: 'gone' }), tab('f', { url: 'file:///Users/x/secret.pdf' }), tab('u', { url: 'lucium-ui://extensions/' })]))).toEqual([])
  })

  it('takes the login out of an address', () => {
    expect(shortcutTabs(state([tab('a', { url: 'https://me:secret@a.example/x' })]))).toEqual([{ id: 'a', title: 'Title a', url: 'https://a.example/x' }])
  })

  it('is bounded', () => {
    expect(shortcutTabs(state(Array.from({ length: SHORTCUT_TABS_MAX + 3 }, (_, i) => tab(`t${i}`))))).toHaveLength(SHORTCUT_TABS_MAX)
  })
})
