import { describe, expect, it } from 'vitest'
import { setLanguage } from './i18n'
import type { Folder } from './model'
import {
  LIVE_FOLDERS_MAX,
  LIVE_INTERVAL_MS,
  LIVE_ITEMS_MAX,
  LIVE_RETRY_MS,
  afterFailure,
  afterLook,
  cleanLiveFolder,
  cleanLiveItems,
  cleanLiveSource,
  defaultLiveName,
  gitlabSource,
  isGitlabHost,
  isGitlabProject,
  liveSourceLabel,
  dueAt,
  isGithubRepo,
  liveFolders,
  liveItemDate,
  liveRequestHeaders,
  liveRequestUrl,
  nextDueFolder,
  nextWakeAt,
  parseLiveSource,
  type LiveFolder
} from './live-folders'

const live = (over: Partial<LiveFolder> = {}): LiveFolder => ({ source: { kind: 'feed', url: 'https://a.example/feed' }, items: [], ...over })
const folder = (id: string, over: Partial<LiveFolder> | null = {}): Folder => ({ id, spaceId: 's', name: id, collapsed: false, ...(over === null ? {} : { live: live(over) }) })

describe('what a person types for a source', () => {
  it('takes owner/name, or a github.com address, for a repository, and the page it is on says what to follow', () => {
    expect(parseLiveSource('owner/repo')).toEqual({ kind: 'github', repo: 'owner/repo', what: 'releases' })
    expect(parseLiveSource('owner/repo', 'commits')).toEqual({ kind: 'github', repo: 'owner/repo', what: 'commits' })
    expect(parseLiveSource('https://github.com/owner/repo')).toEqual({ kind: 'github', repo: 'owner/repo', what: 'releases' })
    expect(parseLiveSource('github.com/owner/repo.git')).toEqual({ kind: 'github', repo: 'owner/repo', what: 'releases' })
    expect(parseLiveSource('https://github.com/owner/repo/issues?q=is%3Aopen')).toEqual({ kind: 'github', repo: 'owner/repo', what: 'issues' })
    expect(parseLiveSource('https://github.com/owner/repo/pull/12')).toEqual({ kind: 'github', repo: 'owner/repo', what: 'pulls' })
    expect(parseLiveSource('https://www.github.com/owner/repo/commits/main', 'releases')).toEqual({ kind: 'github', repo: 'owner/repo', what: 'commits' })
    expect(parseLiveSource('https://github.com/owner/repo/tags')).toEqual({ kind: 'github', repo: 'owner/repo', what: 'tags' })
  })

  it('takes any other http(s) address for a feed, written as the URL parser prints it', () => {
    expect(parseLiveSource(' https://Blog.example/feed.xml ')).toEqual({ kind: 'feed', url: 'https://blog.example/feed.xml' })
    expect(parseLiveSource('http://blog.example/rss')).toEqual({ kind: 'feed', url: 'http://blog.example/rss' })
  })

  it('refuses what is neither: another scheme, a login in the address, a path, a github address with no repository', () => {
    for (const bad of ['', '   ', 'javascript:alert(1)', 'file:///etc/passwd', 'ftp://a.example/feed', 'data:text/xml,<rss/>', 'https://user:pass@a.example/feed', 'https://github.com/', 'https://github.com/owner', 'owner/../repo', '../etc/passwd', 'a/b/c', 'pas une adresse', 'x'.repeat(5000), 'https://a.example/' + 'x'.repeat(3000)]) {
      expect(parseLiveSource(bad), bad.slice(0, 40)).toBeNull()
    }
  })

  it('knows a repository name from a path', () => {
    for (const ok of ['o/r', 'Owner-1/repo.name_x', 'a/b.js']) expect(isGithubRepo(ok), ok).toBe(true)
    for (const bad of ['', 'o', 'o/', '/r', 'o/r/x', 'o/.', 'o/..', 'o/r.git', '-o/r', 'o o/r', 'o/r\n', 'o/r?x=1', 7, null]) expect(isGithubRepo(bad), String(bad)).toBe(false)
  })

  it('names a new folder after its source', () => {
    expect(defaultLiveName({ kind: 'feed', url: 'https://www.blog.example/feed' })).toBe('blog.example')
    expect(defaultLiveName({ kind: 'github', repo: 'o/r', what: 'issues' })).toBe('o/r · tickets ouverts')
    // An address that names nothing: a word of the language in use.
    expect(defaultLiveName({ kind: 'feed', url: '' })).toBe('Flux')
    setLanguage('en')
    try {
      expect(defaultLiveName({ kind: 'feed', url: '' })).toBe('Feed')
    } finally {
      setLanguage('fr')
    }
  })
})

describe('the source as a state holds it', () => {
  it('is cleaned: kind, address and repository checked again', () => {
    expect(cleanLiveSource({ kind: 'feed', url: 'https://a.example/x' })).toEqual({ kind: 'feed', url: 'https://a.example/x' })
    expect(cleanLiveSource({ kind: 'github', repo: 'o/r', what: 'pulls', extra: 1 })).toEqual({ kind: 'github', repo: 'o/r', what: 'pulls' })
    for (const bad of [null, 'x', [], {}, { kind: 'feed' }, { kind: 'feed', url: 'javascript:1' }, { kind: 'github', repo: 'o/r', what: 'secrets' }, { kind: 'github', repo: '../x', what: 'releases' }, { kind: 'ftp', url: 'https://a.example/' }]) {
      expect(cleanLiveSource(bad), JSON.stringify(bad)).toBeNull()
    }
  })

  it('asks GitHub for the public API of the repository only, with no login, and a feed for the address itself', () => {
    expect(liveRequestUrl({ kind: 'feed', url: 'https://a.example/f' })).toBe('https://a.example/f')
    for (const what of ['releases', 'tags', 'commits', 'issues', 'pulls'] as const) {
      expect(liveRequestUrl({ kind: 'github', repo: 'o/r', what }), what).toMatch(/^https:\/\/api\.github\.com\/repos\/o\/r\/(releases|tags|commits|issues|pulls)\?/)
    }
    expect(Object.keys(liveRequestHeaders({ kind: 'github', repo: 'o/r', what: 'tags' })).map((k) => k.toLowerCase()).sort()).toEqual(['accept', 'x-github-api-version'])
    for (const source of [{ kind: 'feed', url: 'https://a.example/f' }, { kind: 'github', repo: 'o/r', what: 'tags' }] as const) {
      expect(Object.keys(liveRequestHeaders(source)).map((k) => k.toLowerCase())).not.toEqual(expect.arrayContaining(['authorization']))
      expect(Object.keys(liveRequestHeaders(source)).map((k) => k.toLowerCase())).not.toEqual(expect.arrayContaining(['cookie']))
    }
  })
})

describe('the live part of a saved folder', () => {
  it('keeps a good one as it is', () => {
    const good: LiveFolder = { source: { kind: 'github', repo: 'o/r', what: 'releases' }, items: [{ title: 'v1', url: 'https://github.com/o/r/releases/tag/v1', at: 5 }], checkedAt: 9, failure: 'HTTP 500' }
    expect(cleanLiveFolder(good)).toEqual(good)
  })

  it('is null when the source is unusable (the folder is then an ordinary one), and repairs the rest', () => {
    expect(cleanLiveFolder({ source: { kind: 'feed', url: 'file:///x' }, items: [] })).toBeNull()
    expect(cleanLiveFolder(null)).toBeNull()
    const out = cleanLiveFolder({ source: { kind: 'feed', url: 'https://a.example/f' }, items: [{ title: 'ok', url: 'https://a.example/1' }, { title: 'dup', url: 'https://a.example/1' }, { title: '', url: 'https://a.example/2' }, { title: 'js', url: 'javascript:1' }, 'x', null], checkedAt: 'hier', failure: '\u0000  ' })
    expect(out).toEqual({ source: { kind: 'feed', url: 'https://a.example/f' }, items: [{ title: 'ok', url: 'https://a.example/1' }] })
  })

  it('keeps at most LIVE_ITEMS_MAX items', () => {
    const many = Array.from({ length: LIVE_ITEMS_MAX + 9 }, (_, i) => ({ title: `T${i}`, url: `https://a.example/${i}` }))
    expect(cleanLiveItems(many)).toHaveLength(LIVE_ITEMS_MAX)
    expect(cleanLiveItems('x')).toEqual([])
  })

  it('looks only at the first LIVE_FOLDERS_MAX live folders', () => {
    const folders = Array.from({ length: LIVE_FOLDERS_MAX + 5 }, (_, i) => folder(`f${i}`))
    expect(liveFolders([folder('plain', null), ...folders])).toHaveLength(LIVE_FOLDERS_MAX)
  })
})

describe('when a folder is due', () => {
  it('is due at once when never looked at, an interval after a look, a longer one after a failure', () => {
    expect(dueAt(live())).toBe(0)
    expect(dueAt(live({ checkedAt: 1000 }))).toBe(1000 + LIVE_INTERVAL_MS)
    expect(dueAt(live({ checkedAt: 1000, failure: 'HTTP 500' }))).toBe(1000 + LIVE_RETRY_MS)
    expect(LIVE_RETRY_MS).toBeGreaterThan(LIVE_INTERVAL_MS)
  })

  it('picks the folder most overdue, and none when none is due', () => {
    const folders = [folder('a', { checkedAt: 5000 }), folder('b', { checkedAt: 1000 }), folder('plain', null), folder('c', { checkedAt: 3000 })]
    expect(nextDueFolder(folders, 1000 + LIVE_INTERVAL_MS)?.id).toBe('b')
    expect(nextDueFolder(folders, 1000 + LIVE_INTERVAL_MS - 1)).toBeNull()
    expect(nextDueFolder([folder('new', {})], 0)?.id).toBe('new')
    expect(nextDueFolder([folder('plain', null)], 10 ** 12)).toBeNull()
  })

  it('has no moment to wake at without a live folder, so that no timer is armed at all', () => {
    expect(nextWakeAt([])).toBeNull()
    expect(nextWakeAt([folder('plain', null)])).toBeNull()
    expect(nextWakeAt([folder('a', { checkedAt: 5000 }), folder('b', { checkedAt: 1000 })])).toBe(1000 + LIVE_INTERVAL_MS)
  })

  it('records a look that worked (no failure left) and one that failed (the last items stay, the reason is told)', () => {
    const before = live({ items: [{ title: 'ancien', url: 'https://a.example/old' }], failure: 'HTTP 500', checkedAt: 1 })
    const worked = afterLook(before, [{ title: 'neuf', url: 'https://a.example/new' }], 99)
    expect(worked).toEqual({ source: before.source, items: [{ title: 'neuf', url: 'https://a.example/new', unread: true }], checkedAt: 99 })
    const failed = afterFailure(before, 'Délai dépassé\u0000', 100)
    expect(failed).toMatchObject({ items: before.items, checkedAt: 100, failure: 'Délai dépassé' })
    expect(afterFailure(before, '   ', 100).failure).toBe('Lecture impossible.')
  })
})

describe('the date of an item, in the tooltip of its row', () => {
  const at = new Date(2026, 9, 24, 12).getTime()

  it('is written in figures in French, and with the month as a word in English, where figures alone do not say which is the day', () => {
    expect(liveItemDate(at)).toBe('24/10/2026')
    setLanguage('en')
    try {
      expect(liveItemDate(at)).toBe('24 Oct 2026')
    } finally {
      setLanguage('fr')
    }
  })

  it('is nothing for an item that has none', () => {
    expect(liveItemDate(undefined)).toBe('')
  })
})

// GitLab (the merge requests of a project, or "mine" with a token the state never holds).
describe('a GitLab source', () => {
  const PROJECT = { kind: 'gitlab', host: 'gitlab.example.fr', mode: 'project', project: 'groupe/sous-groupe/projet' } as const
  const MINE = { kind: 'gitlab', host: 'gitlab.example.fr:8443', mode: 'mine' } as const

  it('is kept by the state as a host, a mode and, for a project, its path: nothing else, whatever the file carries', () => {
    expect(cleanLiveSource(PROJECT)).toEqual(PROJECT)
    expect(cleanLiveSource(MINE)).toEqual(MINE)
    // A token, or any other field a hand-made file holds, does not survive the repair.
    const token = 'glpat-not-a-real-token-0000'
    const repaired = cleanLiveSource({ ...MINE, token, headers: { 'PRIVATE-TOKEN': token } })
    expect(repaired).toEqual(MINE)
    expect(JSON.stringify(repaired)).not.toContain(token)
    expect(JSON.stringify(cleanLiveFolder({ source: { ...PROJECT, token }, items: [], failure: 'x' }))).not.toContain(token)
  })

  it('is refused with a host that is not a plain name, a path that is not a project, or an unknown mode', () => {
    for (const host of ['', 'localhost', 'gitlab', 'GitLab.Example.fr', 'gitlab.example.fr:443', 'gitlab.example.fr:0', 'gitlab.example.fr:99999', 'user@gitlab.example.fr', 'gitlab.example.fr/x', 'gitlab.example.fr?x=1', '192.168.1.1:80x', 'gitlab_x.example.fr', 'gîtlab.example.fr', 'a'.repeat(300) + '.fr']) {
      expect(isGitlabHost(host), host).toBe(false)
      expect(cleanLiveSource({ kind: 'gitlab', host, mode: 'mine' }), host).toBeNull()
    }
    for (const project of ['', 'projet', '/projet', 'groupe/', 'groupe//projet', 'groupe/..', 'groupe/projet.git', 'groupe/projet.atom', 'groupe/projet?x=1', 'groupe/proj et', 'a/'.repeat(25) + 'b']) {
      expect(isGitlabProject(project), project).toBe(false)
      expect(cleanLiveSource({ kind: 'gitlab', host: 'gitlab.example.fr', mode: 'project', project }), project).toBeNull()
    }
    expect(cleanLiveSource({ kind: 'gitlab', host: 'gitlab.example.fr', mode: 'all' })).toBeNull()
    expect(cleanLiveSource({ kind: 'gitlab', host: 'gitlab.example.fr', mode: 'project' })).toBeNull()
    expect(isGitlabHost('gitlab.example.fr:8443')).toBe(true)
    expect(isGitlabProject('groupe/sous-groupe/projet')).toBe(true)
  })

  it('asks the API v4 of the named host over https: the open merge requests of the project, with its path encoded, or those of the user', () => {
    expect(liveRequestUrl(PROJECT)).toBe('https://gitlab.example.fr/api/v4/projects/groupe%2Fsous-groupe%2Fprojet/merge_requests?state=opened&order_by=updated_at&sort=desc&per_page=15')
    expect(liveRequestUrl(MINE)).toBe('https://gitlab.example.fr:8443/api/v4/merge_requests?scope=created_by_me&state=opened&order_by=updated_at&sort=desc&per_page=15')
    // The headers of the state's side hold no token: it is added by the look, to the one host.
    for (const source of [PROJECT, MINE]) expect(Object.keys(liveRequestHeaders(source))).toEqual(['Accept'])
  })

  it('is read from a gitlab.com address, and a self-hosted one from the host and the project typed in the sheet', () => {
    expect(parseLiveSource('https://gitlab.com/gitlab-org/gitlab')).toEqual({ kind: 'gitlab', host: 'gitlab.com', mode: 'project', project: 'gitlab-org/gitlab' })
    // A query is the sign of a page that is not the project (a feed token, a filter): it stays an address to read as a feed.
    expect(parseLiveSource('https://gitlab.com/gitlab-org/gitlab/-/merge_requests?state=opened')?.kind).toBe('feed')
    expect(parseLiveSource('gitlab.com/groupe/sous-groupe/projet/-/merge_requests')).toEqual({ kind: 'gitlab', host: 'gitlab.com', mode: 'project', project: 'groupe/sous-groupe/projet' })
    expect(gitlabSource('https://gitlab.example.fr/', 'project', 'https-not-a-path')).toBeNull()
    expect(gitlabSource('gitlab.example.fr', 'project', '/groupe/projet.git')).toEqual({ kind: 'gitlab', host: 'gitlab.example.fr', mode: 'project', project: 'groupe/projet' })
    expect(gitlabSource('https://gitlab.example.fr/some/page', 'mine')).toEqual({ kind: 'gitlab', host: 'gitlab.example.fr', mode: 'mine' })
    expect(gitlabSource('GitLab.Example.fr:8443', 'mine')).toEqual({ kind: 'gitlab', host: 'gitlab.example.fr:8443', mode: 'mine' })
  })

  it('leaves a GitLab feed, and what is not https or has a login, as it was', () => {
    // The Atom feeds of a GitLab are feeds, as before.
    expect(parseLiveSource('https://gitlab.com/groupe/projet.atom')?.kind).toBe('feed')
    expect(parseLiveSource('https://gitlab.com/groupe/projet/-/merge_requests.atom')?.kind).toBe('feed')
    expect(parseLiveSource('https://gitlab.com/groupe/projet/-/tags?format=atom')?.kind).toBe('feed')
    expect(parseLiveSource('https://gitlab.com/groupe/projet.atom?feed_token=x')?.kind).toBe('feed')
    expect(parseLiveSource('http://gitlab.com/groupe/projet')?.kind).toBe('feed')
    expect(parseLiveSource('https://user:pw@gitlab.com/groupe/projet')).toBeNull()
    // …and the sheet's own entry refuses http, a login and a host with a path in the way of the name.
    expect(gitlabSource('http://gitlab.example.fr', 'mine')).toBeNull()
    expect(gitlabSource('https://user:pw@gitlab.example.fr', 'mine')).toBeNull()
    expect(gitlabSource('localhost', 'mine')).toBeNull()
  })

  it('has a name and a label that carry no token', () => {
    expect(defaultLiveName(PROJECT)).toBe('groupe/sous-groupe/projet · demandes de fusion ouvertes')
    expect(defaultLiveName(MINE)).toBe('gitlab.example.fr:8443 · mes demandes de fusion')
    expect(liveSourceLabel(PROJECT)).toBe('gitlab.example.fr/groupe/sous-groupe/projet')
    expect(liveSourceLabel(MINE)).toBe('gitlab.example.fr:8443 (mine)')
  })
})
