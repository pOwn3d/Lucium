import { beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from './i18n'
import { nothingOfYours, shortEmptyList, withPrivateCommands } from './command-bar-lines'
import { documentOffer } from './document-offer'
import { accessOn, declaredAccess } from './extensions-popover'
import { parseMarkdown } from './markdown-lite'
import type { Candidate } from './command-bar-types'
import { TAB_URL_MAX } from './state-clean'

const tab = (n: number): Candidate => ({ kind: 'tab', id: `t${n}`, label: `T${n}`, detail: '', tabId: `${n}`, url: `https://t${n}.test/` })
const action = (name: 'new-space' | 'find' | 'downloads' | 'settings' | 'archive'): Candidate => ({ kind: 'action', id: `action:${name}`, label: name, detail: '', action: name })
const search: Candidate = { kind: 'open', id: 'open', label: 'zzz', detail: '', url: 'https://s.test/?q=zzz', search: true }
const address: Candidate = { kind: 'open', id: 'open', label: 'exemple.org', detail: '', url: 'https://exemple.org' }

beforeEach(() => setLanguage('fr'))

describe('the list before anything is typed', () => {
  it('keeps five tabs and three commands, without « Nouvel espace », then « Tout voir »', () => {
    const all = [...[1, 2, 3, 4, 5, 6, 7].map(tab), action('new-space'), action('find'), action('downloads'), action('settings'), action('archive')]
    expect(shortEmptyList(all).map((c) => c.id)).toEqual(['t1', 't2', 't3', 't4', 't5', 'action:find', 'action:downloads', 'action:settings', 'more'])
  })

  it('has no « Tout voir » when nothing is left out', () => {
    expect(shortEmptyList([tab(1), action('find')]).map((c) => c.id)).toEqual(['t1', 'action:find'])
  })
})

describe('nothing of yours', () => {
  it('is said of a search that matched nothing of the lists, and of nothing else', () => {
    expect(nothingOfYours('zzz', [search])).toBe(true)
    expect(nothingOfYours('zzz', [search, tab(1)])).toBe(false)
    expect(nothingOfYours('', [search])).toBe(false)
    expect(nothingOfYours('exemple.org', [address])).toBe(false)
  })
})

describe('the private commands', () => {
  const ids = (query: string, where: { window: boolean; mode: boolean }, list: Candidate[] = [address]): string[] => withPrivateCommands(list, query, where).map((c) => c.id)

  it('offers a private window after an address, only where a window may be asked for', () => {
    expect(ids('exemple.org', { window: true, mode: false })).toEqual(['open', 'action:open-private-window'])
    expect(ids('exemple.org', { window: false, mode: false })).toEqual(['open'])
    expect(ids('zzz', { window: true, mode: false }, [search])).toEqual(['open'])
  })

  it.each(['file:///tmp/a.html', 'about:blank', 'data:text/html,a', `https://a.test/${'a'.repeat(TAB_URL_MAX)}`])('offers no private window for an address the main process refuses: %s', (url) => {
    expect(ids('a', { window: true, mode: false }, [{ ...address, url } as Candidate])).toEqual(['open'])
  })

  it('offers the private mode to who names it, only where it exists', () => {
    expect(ids('mode priv', { window: false, mode: true }, [search])).toEqual(['open', 'action:private-mode'])
    expect(ids('mode priv', { window: false, mode: false }, [search])).toEqual(['open'])
    expect(ids('mo', { window: false, mode: true }, [search])).toEqual(['open'])
  })
})

describe('the band of a raw document', () => {
  it('is offered by the address alone, on a web page or a file, and not for JSON while its viewer is on', () => {
    expect(documentOffer('https://a.test/d.json?x=1', false)).toBe('json')
    expect(documentOffer('https://a.test/d.json', true)).toBeNull()
    expect(documentOffer('file:///tmp/notes.MD', true)).toBe('markdown')
    for (const other of ['https://a.test/page', 'https://a.test/?f=x.md', 'lucium-ui://x/y.md', 'not an address']) expect(documentOffer(other, false), other).toBeNull()
  })

  it('reads code and links of a document, and neither in a summary', () => {
    const source = '```\n**x** = 1\n```\n[lien](a.html) et `c`'
    expect(parseMarkdown(source, { document: true })).toEqual([
      { kind: 'code', text: '**x** = 1' },
      { kind: 'paragraph', spans: [{ kind: 'link', text: 'lien', href: 'a.html' }, { kind: 'text', text: ' et ' }, { kind: 'code', text: 'c' }] }
    ])
    expect(JSON.stringify(parseMarkdown(source))).not.toContain('"link"')
  })
})

describe('what an extension says of the site', () => {
  it('reads host permissions, content scripts and activeTab, and says nothing of a page that is no web page', () => {
    const site = declaredAccess({ host_permissions: ['https://exemple.org/*'] })
    const scripts = declaredAccess({ content_scripts: [{ matches: ['<all_urls>'] }] })
    const click = declaredAccess({ permissions: ['activeTab', 'storage'] })
    expect(accessOn(site, 'https://exemple.org/a')).toBe('site')
    expect(accessOn(site, 'https://autre.test/')).toBeUndefined()
    expect(accessOn(scripts, 'https://autre.test/')).toBe('site')
    expect(accessOn(click, 'https://autre.test/')).toBe('click')
    expect(accessOn(scripts, 'lucium-ui://settings/')).toBeUndefined()
    expect(accessOn(click, 'lucium-ui://settings/')).toBeUndefined()
    expect(declaredAccess(undefined)).toEqual({ hosts: [], activeTab: false })
  })
})
