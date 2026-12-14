import { describe, expect, it } from 'vitest'
import { fontList, newTabOverride, parseFrameDetails, parseSearchQuery, parseSpeak, partitionKeyOf, readingListArgs, readingListOf, readingListUrl, searchAddress, ttsVoices } from './extension-small-apis'
import { shimAllowed, shimEventAllowed } from './chrome-compat'
import { interfaceMayDispatch } from './ipc-policy'
import { cleanProfileOverrides, withNewTabExtension } from './profiles'
import { cleanReadLater } from './state-clean'
import type { ReadLaterItem } from './model'

const EXT = 'a'.repeat(32)
const OTHER = 'b'.repeat(32)

describe('permissions of the small APIs', () => {
  const calls = [['search', 'query', 'search'], ['fontSettings', 'getFontList', 'fontSettings'], ['tts', 'speak', 'tts'], ['readingList', 'query', 'readingList'], ['cookies', 'getPartitionKey', 'cookies']] as const
  it.each(calls)('opens chrome.%s.%s to the permission %s alone', (api, method, permission) => {
    expect(shimAllowed({ manifest_version: 3, permissions: [permission] }, api, method)).toBe(true)
    expect(shimAllowed({ manifest_version: 3, permissions: ['storage'] }, api, method)).toBe(false)
    expect(shimAllowed({ manifest_version: 3, permissions: [permission] }, api, 'somethingElse')).toBe(false)
  })
  it('keeps the reading list for Manifest V3, and its events and those of speech for who may ask', () => {
    expect(shimAllowed({ manifest_version: 2, permissions: ['readingList'] }, 'readingList', 'query')).toBe(false)
    expect(shimEventAllowed({ permissions: [] }, 'tts', 'event')).toBe(false)
    expect(shimEventAllowed({ permissions: ['tts'] }, 'tts', 'event')).toBe(true)
    expect(shimEventAllowed({ permissions: [] }, 'readingList', 'onEntryAdded')).toBe(false)
  })
  it('lets no page of the interface give the new tab or write the list for an extension', () => {
    const known = { used: [], picked: [] } as never
    for (const type of ['extension/set-new-tab', 'readlater/put', 'readlater/update']) expect(interfaceMayDispatch({ type }, known)).toBe(false)
  })
})

describe('chrome.search.query', () => {
  it('refuses what the platform refuses, in its words', () => {
    expect(() => parseSearchQuery({ text: '' })).toThrow('Empty text parameter.')
    expect(() => parseSearchQuery({ text: 'a', tabId: 1, disposition: 'NEW_TAB' })).toThrow("Cannot set both 'disposition' and 'tabId'.")
    expect(() => parseSearchQuery({ text: 'a', disposition: 'ELSEWHERE' })).toThrow('No matching signature')
    expect(parseSearchQuery({ text: 'a' })).toEqual({ text: 'a', disposition: 'CURRENT_TAB' })
  })
  it('always searches, even a text that looks like an address, and keeps it inside the query', () => {
    expect(searchAddress('https://s.example/?q=%s', 'https://x.example/a?b&c=$&')).toBe('https://s.example/?q=https%3A%2F%2Fx.example%2Fa%3Fb%26c%3D%24%26')
  })
})

describe('chrome.readingList', () => {
  const item = (url: string, profileId?: string): ReadLaterItem => ({ id: url + profileId, url, title: 't', savedAt: 1, ...(profileId ? { profileId } : {}) })
  it('shows a profile its own pages, and an old unmarked page only when no other profile exists', () => {
    const list = [item('https://a.example/', 'default'), item('https://b.example/', 'work'), item('https://old.example/')]
    expect(readingListOf(list, 'default', ['default', 'work']).map((i) => i.url)).toEqual(['https://a.example/'])
    expect(readingListOf(list, 'default', ['default']).map((i) => i.url)).toEqual(['https://a.example/', 'https://old.example/'])
  })
  it('checks addresses and arguments', () => {
    expect(() => readingListUrl('nope')).toThrow('URL is not valid.')
    expect(() => readingListUrl('file:///etc/hosts')).toThrow('URL is not supported.')
    expect(readingListUrl('https://a.example')).toBe('https://a.example/')
    expect(() => readingListArgs('addEntry', { url: 'https://a.example/' })).toThrow('No matching signature')
  })
  it('keeps one address per profile when a state is read again', () => {
    const entry = (id: string, profileId: string) => ({ id, url: 'https://a.example/', title: 't', savedAt: 1, profileId })
    expect(cleanReadLater([entry('1', 'default'), entry('2', 'work'), entry('3', 'work')]).map((i) => i.id)).toEqual(['1', '2'])
  })
})

describe('chrome.tts', () => {
  it('refuses values out of the platform ranges', () => {
    expect(() => parseSpeak('a', { rate: 11 })).toThrow('Invalid rate.')
    expect(() => parseSpeak('a', { pitch: -1 })).toThrow('Invalid pitch.')
    expect(() => parseSpeak('a', { volume: 2 })).toThrow('Invalid volume.')
    expect(() => parseSpeak('a', { lang: 'not a tag' })).toThrow('Invalid lang.')
    expect(() => parseSpeak('a'.repeat(32769), {})).toThrow('Utterance length is too long.')
  })
  it('lists the voices of the computer only: a remote one would send the text to a server', () => {
    expect(ttsVoices([{ name: 'Thomas', lang: 'fr-FR', localService: true }, { name: 'Cloud', lang: 'fr-FR', localService: false }]).map((v) => v.voiceName)).toEqual(['Thomas'])
  })
})

describe('fonts and cookie partitions', () => {
  it('gives one entry per family', () => {
    expect(fontList(['Menlo', 'Arial', 'Menlo', ''])).toEqual([{ fontId: 'Arial', displayName: 'Arial' }, { fontId: 'Menlo', displayName: 'Menlo' }])
  })
  it('names the frame as Chrome does', () => {
    expect(() => parseFrameDetails({})).toThrow('Either `documentId` or `tabId` must be specified.')
    expect(() => parseFrameDetails({ frameId: 0 })).toThrow('`frameId` may not be 0 if no `tabId` is present.')
    expect(() => parseFrameDetails({ documentId: 'x' })).toThrow('Invalid `documentId`.')
  })
  it('keys on the top site with its scheme, and says when another site is in between', () => {
    expect(partitionKeyOf(['https://www.example.co.uk'])).toEqual({ topLevelSite: 'https://example.co.uk', hasCrossSiteAncestor: false })
    expect(partitionKeyOf(['https://a.example.com', 'https://ads.test', 'https://example.com'])).toEqual({ topLevelSite: 'https://example.com', hasCrossSiteAncestor: true })
    expect(partitionKeyOf(['null', 'https://example.com']).hasCrossSiteAncestor).toBe(true)
    expect(() => partitionKeyOf(['null'])).toThrow('not serializable')
  })
})

describe('the new tab of an extension', () => {
  it('takes a page of the extension only', () => {
    expect(newTabOverride({ chrome_url_overrides: { newtab: '/dashboard.html' } })).toBe('dashboard.html')
    for (const newtab of ['https://evil.example/', '//evil.example/x', '../x.html', 'javascript:alert(1)', 'a\\b', '']) expect(newTabOverride({ chrome_url_overrides: { newtab } }), newtab).toBeNull()
  })
  it('is off until the person allows it, one extension per profile', () => {
    expect(withNewTabExtension({}, 'default', EXT, false)).toEqual({})
    const on = withNewTabExtension({}, 'default', EXT, true)
    expect(on).toEqual({ default: { newTabExtension: EXT } })
    expect(withNewTabExtension(on, 'default', OTHER, false)).toBe(on)
    expect(withNewTabExtension(on, 'default', OTHER, true)).toEqual({ default: { newTabExtension: OTHER } })
    expect(withNewTabExtension(on, 'default', EXT, false)).toEqual({})
    expect(cleanProfileOverrides(on)).toEqual(on)
    expect(cleanProfileOverrides({ default: { newTabExtension: 'https://evil.example' } })).toEqual({})
  })
})
