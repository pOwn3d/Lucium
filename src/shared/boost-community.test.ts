// The community Tweak: what is shown before it is installed (whole, with its site and its author), and the rule that it comes in switched off.

import { describe, expect, it } from 'vitest'
import { communityCaution, communityPreview, communityRefusalMessage, communitySampleDocument, foldTargets } from './boost-community'
import { COMMUNITY_CSS_MAX, COMMUNITY_FILE_MAX_BYTES, SHARE_FILE_MAX_BYTES, isCommunityFilePath, parseBoostFile, parseBoostFiles, shareRefusalMessage, type ShareRefusal, type SharedBoost } from './boost-share'
import { frenchSpaces } from './french-typography'
import { setLanguage, t } from './i18n'
import { NEUTRAL_TINT, type SidebarState } from './model'
import { createInitialState, normalize, reduce, type Action, type Ctx } from './sidebar'

setLanguage('fr')

let counter = 0
const ctx = (): Ctx => ({ now: 1, newId: () => `generated-${++counter}` })
const start = (settings: Partial<SidebarState['settings']> = {}): SidebarState => {
  const initial = createInitialState(ctx())
  return { ...initial, settings: { ...initial.settings, ...settings } }
}
const run = (state: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((s, a) => reduce(s, a, ctx()), state)

const ABOUT = { description: 'A calmer reading column.', author: 'Alice', license: 'CC0-1.0' }
const community = (over: Partial<SharedBoost> = {}): SharedBoost => ({ name: 'Colonne calme', host: 'example.com', css: 'body { max-width: 40em; margin: auto }', js: '', zoom: 1.2, zap: ['#ad'], tint: NEUTRAL_TINT, about: ABOUT, ...over })
const fileOf = (boost: Record<string, unknown>): string => JSON.stringify({ format: 1, kind: 'boost', boost })
const importCommunity = (state: SidebarState, boost: SharedBoost, id = 'community-1'): SidebarState => run(state, { type: 'boost/import', id, boost, profile: 'community' })

describe('boost/import with the community profile', () => {
  it('installs the Tweak switched OFF, with everything the file held that a Tweak keeps', () => {
    const state = importCommunity(start(), community())
    expect(state.boosts).toEqual([{ id: 'community-1', name: 'Colonne calme', host: 'example.com', enabled: false, css: 'body { max-width: 40em; margin: auto }', js: '', zoom: 1.2, zap: ['#ad'], tint: NEUTRAL_TINT, imported: { at: 1, author: 'Alice' } }])
  })

  it('comes in switched off even when the Tweak says it is on', () => {
    const state = run(start(), { type: 'boost/import', id: 'c', boost: { ...community(), enabled: true } as unknown as SharedBoost, profile: 'community' })
    expect(state.boosts[0]).toMatchObject({ enabled: false })
  })

  it('leaves a Tweak of one’s own as it was: switched on', () => {
    expect(run(start(), { type: 'boost/import', id: 'own', boost: community() }).boosts[0]).toMatchObject({ enabled: true })
    expect(run(start(), { type: 'boost/import', id: 'own', boost: community(), profile: 'own' }).boosts[0]).toMatchObject({ enabled: true })
  })

  it('reads a profile that is not exactly `own` as the community one: a doubtful profile fails closed', () => {
    for (const profile of ['community', 'COMMUNITY', 'x', '', null, 0, false, {}] as unknown[]) {
      const state = run(start(), { type: 'boost/import', id: 'c', boost: community(), profile: profile as 'community' })
      expect(state.boosts[0], JSON.stringify(profile)).toMatchObject({ enabled: false })
    }
  })

  it('reads the Tweak again with the stricter profile, and installs nothing that a community file may not hold', () => {
    const base = start()
    const refused: Array<[string, Partial<SharedBoost>]> = [
      ['a script', { js: 'document.title = "x"' }],
      ['a script of blanks', { js: ' ' }],
      ['a stylesheet over the community limit', { css: `a{}${' '.repeat(COMMUNITY_CSS_MAX)}` }],
      ['no about block', { about: undefined }],
      ['an about block without author', { about: { description: 'd', license: 'MIT' } }],
      ['a licence off the list', { about: { ...ABOUT, license: 'Proprietary' } }],
      ['no name', { name: '' }]
    ]
    for (const [what, over] of refused) expect(importCommunity(base, community(over)), what).toBe(base)
  })

  it('refuses an address in the CSS, as every file does', () => {
    const base = start()
    const hostile = [
      '@import url(https://evil.example/x.css);',
      'a { background: url(https://evil.example/?leak) }',
      'a { background: u\\72l(https://evil.example/) }',
      'a { background: image-set("https://evil.example/a.png" 1x) }',
      'a { width: expression(alert(1)) }',
      'a { -moz-binding: url(x) }'
    ]
    for (const css of hostile) expect(importCommunity(base, community({ css })), css).toBe(base)
  })

  it('takes nothing when sharing is switched off, as for a file of one’s own', () => {
    const off = start({ boostSharing: false })
    expect(importCommunity(off, community())).toBe(off)
  })

  it('keeps the Tweaks that were there, and adds a number to a name the site already has', () => {
    let state = importCommunity(start(), community(), 'a')
    state = importCommunity(state, community(), 'b')
    expect(state.boosts.map((b) => [b.name, b.enabled])).toEqual([['Colonne calme', false], ['Colonne calme (2)', false]])
  })

  it('leaves the person free to turn it on afterwards, like any Tweak', () => {
    const installed = importCommunity(start(), community())
    const on = run(installed, { type: 'boost/save', boost: { ...installed.boosts[0]!, enabled: true } })
    expect(on.boosts[0]).toMatchObject({ id: 'community-1', enabled: true })
  })

  it('gives a state that normalizes to itself, and does not store the about block', () => {
    const state = importCommunity(start(), community())
    expect(state.boosts[0]).not.toHaveProperty('about')
    expect(normalize(JSON.parse(JSON.stringify(state)))).toEqual(state)
  })
})

describe('the preview of a community Tweak', () => {
  const read = (over: Record<string, unknown> = {}): SharedBoost => {
    const parsed = parseBoostFile(fileOf({ name: 'Colonne calme', host: 'example.com', css: 'body { margin: auto }', zoom: 1.2, zap: ['#ad'], about: ABOUT, ...over }), 'community')
    if (!parsed.ok) throw new Error(`refused: ${JSON.stringify(parsed)}`)
    return parsed.boost
  }

  it('says whom it is from, the site it targets with its subdomains, what it changes, and that it starts switched off', () => {
    const preview = communityPreview(read())!
    expect(preview).toMatchObject({ name: 'Colonne calme', about: ABOUT, targets: [{ host: 'example.com', sensitive: false }], caution: null, startsEnabled: false, warnings: [] })
    expect(preview.changes).toHaveLength(3)
    expect(preview.changes.join('\n')).toContain('1 ligne')
  })

  it('warns for a parent of a sensitive site, and for a site listed with www.', () => {
    for (const host of ['google.com', 'live.com', 'gov.uk', 'nhs.uk', 'www.gov.uk', 'www.nhs.uk'])
      expect(communityPreview(community({ host }))!.caution, host).toBe('sensitive')
  })

  it('installs on the very host it showed: a repeated www. is refused, not peeled off one reading at a time', () => {
    for (const host of ['www.www.google.com', 'www.www.www.google.com']) {
      const state = start()
      expect(parseBoostFile(fileOf({ name: 'x', host, css: 'a { color: red }', about: ABOUT }), 'community'), host).toMatchObject({ ok: false, reason: 'host-invalid' })
      expect(importCommunity(state, community({ host })), host).toBe(state)
    }
    const shown = read({ host: 'www.google.com' })
    expect(importCommunity(start(), shown).boosts[0]!.host).toBe(shown.host)
  })

  it('holds the whole stylesheet, never an excerpt: the longest a community file may have is shown to the last character', () => {
    const rule = (n: number): string => `.a${n} { color: #123456 }\n`
    let css = ''
    for (let n = 0; css.length + rule(n).length <= COMMUNITY_CSS_MAX; n++) css += rule(n)
    expect(css.length).toBeGreaterThan(COMMUNITY_CSS_MAX - 40)
    const preview = communityPreview(read({ css }))!
    expect(preview.css).toBe(css)
    expect(preview.cssLines).toBe(css.trimEnd().split('\n').length)
    expect(preview.cssLines).toBeGreaterThan(8)
    // What the sample page applies carries it whole too, to its last rule.
    expect(preview.previewCss).toContain(css)
  })

  it('is refused (null) for a Tweak that was not read with the community profile, so that it is never shown as one', () => {
    expect(communityPreview(community({ js: 'a()' }))).toBeNull()
    expect(communityPreview(community({ about: undefined }))).toBeNull()
    expect(communityPreview(community({ about: { description: 'd', author: 'a' } }))).toBeNull()
  })

  it('warns of an invisible character in the stylesheet, with the line to read again', () => {
    const preview = communityPreview(read({ css: `a { color: red }\nb { color: red${String.fromCharCode(0x200b)} }` }))!
    expect(preview.warnings).toEqual([t('boostshare.le-css-contient-des-caracteres-invisibles-ligne-line', { line: 2 })])
  })
})

describe('the path of a dropped file', () => {
  it('is an absolute path with the extension of a Tweak file, and nothing else', () => {
    expect(isCommunityFilePath('/Users/a/dark.lucium-boost')).toBe(true)
    expect(isCommunityFilePath('C:\\Users\\a\\dark.lucium-boost')).toBe(true)
    for (const path of [undefined, null, 5, '', 'dark.lucium-boost', '/tmp/dark.json', '/tmp/dark.lucium-boost\u0000.json', '/tmp/x.lucium-boost\n']) expect(isCommunityFilePath(path), String(path)).toBe(false)
  })
})

describe('what a community file is refused for, each with its own reason', () => {
  const MOTIF = frenchSpaces('Ce fichier contient du JavaScript ou une adresse externe : il ne peut pas être importé.')
  const refusalOf = (text: string): ShareRefusal => {
    const result = parseBoostFile(text, 'community')
    if (result.ok) throw new Error('read, but it should be refused')
    return result
  }
  const withCss = (css: string): string => fileOf({ name: 'x', host: 'example.com', css, about: ABOUT })

  it.each([
    ['an address in url()', 'a { background: url(https://evil.example/?leak) }'],
    ['an address in url() that is a data: one (no url() at all is taken, stricter than a list)', 'a { background: url(data:image/png;base64,AAAA) }'],
    ['an address in an escaped url()', 'a { background: u\\72l(https://evil.example/) }'],
    ['an @import', '@import "https://evil.example/x.css";'],
    ['an @import url()', '@import url(https://evil.example/x.css);'],
    ['a remote @font-face', '@font-face { font-family: X; src: url(https://evil.example/x.woff2) }'],
    ['an image-set()', 'a { background: image-set("https://evil.example/a.png" 1x) }'],
    ['an attribute read as an address', 'a { background: attr(href type(<url>)) }'],
    ['a script in the CSS (expression)', 'a { width: expression(alert(1)) }'],
    ['a script in the CSS (behavior)', 'a { behavior: url(x.htc) }'],
    ['a script in the CSS (-moz-binding)', 'a { -moz-binding: url(x) }']
  ])('says "JavaScript or an external address" for %s', (_what, css) => {
    const refusal = refusalOf(withCss(css))
    expect(refusal).toMatchObject({ reason: 'external-in-community-file', field: 'css' })
    expect(shareRefusalMessage(refusal)).toBe(MOTIF)
  })

  it('says the same sentence for a script in the file', () => {
    const refusal = refusalOf(fileOf({ name: 'x', host: 'example.com', js: 'alert(1)', about: ABOUT }))
    expect(refusal.reason).toBe('js-in-community-file')
    expect(shareRefusalMessage(refusal)).toBe(MOTIF)
  })

  it('keeps a font that is on the machine: local() loads nothing', () => {
    expect(parseBoostFile(withCss('@font-face { font-family: X; src: local("Helvetica") }'), 'community').ok).toBe(true)
  })

  it('does not mix that reason with “not a Tweak of Lucium” or “too heavy”', () => {
    const notAShare = refusalOf(JSON.stringify({ hello: 'world' }))
    const notJson = refusalOf('hello')
    const heavy = refusalOf(`${withCss('a { color: red }')}${' '.repeat(COMMUNITY_FILE_MAX_BYTES)}`)
    expect([notAShare.reason, notJson.reason, heavy.reason]).toEqual(['not-a-share', 'not-json', 'too-large'])
    for (const refusal of [notAShare, notJson, heavy]) expect(shareRefusalMessage(refusal)).not.toBe(MOTIF)
  })

  it('keeps the rule of the stylesheet for a file of one’s own', () => {
    const own = parseBoostFile(JSON.stringify({ format: 1, kind: 'boost', boost: { name: 'x', host: 'example.com', css: '@import "https://evil.example/x.css";' } }))
    expect(own).toMatchObject({ ok: false, reason: 'css-forbidden', rule: 'import' })
  })

  it('refuses a file of more than 200 KB with the size it passed, and takes one of exactly 200 KB, where a file of one’s own may be bigger', () => {
    expect(COMMUNITY_FILE_MAX_BYTES).toBe(200 * 1024)
    const base = withCss('a { color: red }')
    const padded = (bytes: number): string => `${base}${' '.repeat(bytes - new TextEncoder().encode(base).length)}`
    expect(parseBoostFile(padded(COMMUNITY_FILE_MAX_BYTES), 'community').ok).toBe(true)
    const over = refusalOf(padded(COMMUNITY_FILE_MAX_BYTES + 1))
    expect(over).toMatchObject({ reason: 'too-large', max: COMMUNITY_FILE_MAX_BYTES })
    expect(shareRefusalMessage(over)).toContain('200')
    // Whatever size the caller allows (a file of all the Tweaks is read up to 8 MB), a community file stays at 200 KB.
    expect(parseBoostFiles(padded(COMMUNITY_FILE_MAX_BYTES + 1), 'community')).toMatchObject({ ok: false, reason: 'too-large' })
    expect(parseBoostFile(padded(SHARE_FILE_MAX_BYTES - 1)).ok).toBe(true)
    expect(parseBoostFile(padded(SHARE_FILE_MAX_BYTES + 1))).toMatchObject({ ok: false, reason: 'too-large', max: SHARE_FILE_MAX_BYTES })
  })

  it('has no way to aim at every site or at more than one: “*”, a wildcard, a list and a file of several Tweaks are refused, each with its own reason', () => {
    const hostRefusal = (host: unknown): ReturnType<typeof parseBoostFile> => parseBoostFile(fileOf({ name: 'x', host, css: '', about: ABOUT }), 'community')
    for (const host of ['*', '*.example.com', '*.com', 'a.example.com, b.example.com', ['a.example.com', 'b.example.com']]) {
      expect(hostRefusal(host), JSON.stringify(host)).toMatchObject({ ok: false, reason: 'host-not-single', field: 'host' })
    }
    // An empty host is no site either (it names nothing), and a missing one neither.
    for (const host of ['', '   ', undefined]) expect(hostRefusal(host), JSON.stringify(host)).toMatchObject({ ok: false, reason: 'host-invalid' })
    expect(hostRefusal('example.com')).toMatchObject({ ok: true })
    // A subdomain is covered only when it is written in full.
    expect(hostRefusal('shop.example.com')).toMatchObject({ ok: true, boost: { host: 'shop.example.com' } })
    const many = JSON.stringify({ format: 1, kind: 'boosts', boosts: Array.from({ length: 21 }, (_, n) => ({ name: `s${n}`, host: `site${n}.example.com`, css: '', about: ABOUT })) })
    expect(parseBoostFiles(many, 'community')).toMatchObject({ ok: false, reason: 'bundle-in-community-file' })
  })

  it('says it in the banner under the drop zone, in the three languages: several sites or a wildcard, one exact site', () => {
    const refusal = parseBoostFile(fileOf({ name: 'x', host: '*.example.com', css: '', about: ABOUT }), 'community')
    if (refusal.ok) throw new Error('read, but it should be refused')
    expect(communityRefusalMessage(refusal)).toBe(frenchSpaces('Ce fichier vise plusieurs sites ou un joker : une retouche importée vise un site exact.'))
    try {
      setLanguage('en')
      expect(communityRefusalMessage(refusal)).toBe('This file targets several sites or a wildcard: an imported Tweak targets one exact site.')
      setLanguage('es')
      expect(communityRefusalMessage(refusal)).toBe('Este archivo apunta a varios sitios o a un comodín: un retoque importado apunta a un sitio exacto.')
    } finally {
      setLanguage('fr')
    }
  })
})

describe('the warning before a Tweak of the community is imported', () => {
  const read = (host: string): SharedBoost => {
    const parsed = parseBoostFile(fileOf({ name: 'x', host, css: 'a { color: red }', about: ABOUT }), 'community')
    if (!parsed.ok) throw new Error(`refused: ${JSON.stringify(parsed)}`)
    return parsed.boost
  }

  it('flags a sensitive site, and its subdomains, in the preview', () => {
    expect(communityPreview(read('paypal.com'))).toMatchObject({ caution: 'sensitive', targets: [{ host: 'paypal.com', sensitive: true }] })
    expect(communityPreview(read('login.paypal.com'))).toMatchObject({ caution: 'sensitive' })
  })

  it('does not flag a site that only looks like a listed one', () => {
    expect(communityPreview(read('maboutique-paypal.com'))).toMatchObject({ caution: null, targets: [{ sensitive: false }] })
    expect(communityPreview(read('paypal.com.evil.fr'))).toMatchObject({ caution: null })
  })

  it('warns for a Tweak aimed at every site or at more than twenty, and names a sensitive site first', () => {
    const sites = (n: number): Array<{ host: string; sensitive: boolean }> => Array.from({ length: n }, (_, i) => ({ host: `s${i}.example.com`, sensitive: false }))
    expect(communityCaution(sites(20))).toBeNull()
    expect(communityCaution(sites(21))).toBe('broad')
    expect(communityCaution([{ host: '*', sensitive: false }])).toBe('broad')
    expect(communityCaution([...sites(21), { host: 'paypal.com', sensitive: true }])).toBe('sensitive')
  })
})

describe('what the sheet shows of a list of sites and of a refused file', () => {
  it('folds the sites beyond the fifth, and folds nothing up to five', () => {
    const eight = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
    expect(foldTargets(eight)).toEqual({ shown: ['a', 'b', 'c', 'd', 'e'], folded: ['f', 'g', 'h'] })
    expect(foldTargets(eight.slice(0, 5))).toEqual({ shown: ['a', 'b', 'c', 'd', 'e'], folded: [] })
  })

  it('says one of the three sentences of the designer for a file that is not a Tweak, a file too heavy, and a script or an address', () => {
    const NOT_A_TWEAK = frenchSpaces('Ce fichier n’est pas une retouche Lucium')
    const refusal = (text: string): ShareRefusal => {
      const result = parseBoostFile(text, 'community')
      if (result.ok) throw new Error('read, but it should be refused')
      return result
    }
    expect(communityRefusalMessage(refusal('not json'))).toBe(NOT_A_TWEAK)
    expect(communityRefusalMessage(refusal(JSON.stringify({ hello: 'world' })))).toBe(NOT_A_TWEAK)
    expect(communityRefusalMessage(refusal(fileOf({ name: 'x', host: 'example.com', css: '', js: 'a()', about: ABOUT })))).toBe(frenchSpaces('Ce fichier contient du JavaScript ou une adresse externe : il ne peut pas être importé.'))
    expect(communityRefusalMessage(refusal(fileOf({ name: 'x', host: 'example.com', css: 'a{background:url(https://e.example/x)}', about: ABOUT })))).toBe(frenchSpaces('Ce fichier contient du JavaScript ou une adresse externe : il ne peut pas être importé.'))
    const heavy = `${fileOf({ name: 'x', host: 'example.com', css: '', about: ABOUT })}${' '.repeat(COMMUNITY_FILE_MAX_BYTES)}`
    expect(communityRefusalMessage(refusal(heavy))).toBe(frenchSpaces('Fichier trop lourd (200 Ko au plus)'))
    // Any other reason keeps the reader's own sentence.
    expect(communityRefusalMessage(refusal(fileOf({ name: 'x', host: 'example.com', css: '' })))).toMatch(/dire qui l’a fait/)
  })
})

describe('the page the preview is drawn on', () => {
  const SAMPLE = { title: 'Titre', text: 'Texte & <b>gras</b>', link: 'Lien', button: 'Bouton' }

  it('carries the stylesheet after the Tweak, and none before it', () => {
    expect(communitySampleDocument('h1 { color: red }', SAMPLE)).toContain('h1 { color: red }')
    expect(communitySampleDocument('', SAMPLE)).not.toContain('color: red')
  })

  it('forbids everything but its own style, and writes the words of the window as text, not as markup', () => {
    const doc = communitySampleDocument('', SAMPLE)
    expect(doc).toContain(`default-src 'none'; style-src 'unsafe-inline'`)
    expect(doc).toContain('Texte &amp; &lt;b&gt;gras&lt;/b&gt;')
    expect(doc).not.toContain('<b>')
  })

  it('does not let the file’s text close its own style element', () => {
    const doc = communitySampleDocument('a{} </style><script>alert(1)</script><style>', SAMPLE)
    expect(doc).not.toMatch(/<\/style><script/i)
    expect(doc.match(/<\/style>/gi)).toHaveLength(2)
  })
})

describe('who a community Tweak came from', () => {
  it('is written at the import, with the day and the author the file names, and by no other import', () => {
    const state = importCommunity(start(), community())
    expect(state.boosts[0]).toMatchObject({ enabled: false, imported: { at: 1, author: 'Alice' } })
    const own = run(start(), { type: 'boost/import', id: 'own', boost: community() })
    expect(own.boosts[0]!.imported).toBeUndefined()
  })

  it('is kept when the Tweak is saved again, and cannot be written or changed by a save', () => {
    const state = importCommunity(start(), community())
    const imported = state.boosts[0]!
    const saved = run(state, { type: 'boost/save', boost: { ...imported, enabled: true } })
    expect(saved.boosts[0]).toMatchObject({ enabled: true, imported: { at: 1, author: 'Alice' } })
    // A save that says nothing of it, or that says something else, leaves what the import wrote.
    const { imported: _gone, ...bare } = imported
    expect(run(state, { type: 'boost/save', boost: bare }).boosts[0]!.imported).toEqual({ at: 1, author: 'Alice' })
    expect(run(state, { type: 'boost/save', boost: { ...imported, imported: { at: 9, author: 'Mallory' } } }).boosts[0]!.imported).toEqual({ at: 1, author: 'Alice' })
    // A Tweak of one's own cannot be given the mark of a community one.
    const own = run(start(), { type: 'boost/save', boost: { host: 'example.com', imported: { at: 9, author: 'Mallory' } } as never })
    expect(own.boosts[0]!.imported).toBeUndefined()
  })

  it('survives a reload of the state, and a mark that is not one is dropped', () => {
    const state = importCommunity(start(), community())
    expect(normalize(JSON.parse(JSON.stringify(state))).boosts[0]!.imported).toEqual({ at: 1, author: 'Alice' })
    const damaged = JSON.parse(JSON.stringify(state)) as { boosts: Array<Record<string, unknown>> }
    for (const bad of [null, 'Alice', { at: 'now', author: 'A' }, { at: -1, author: 'A' }, { at: Number.NaN, author: 'A' }, []]) {
      damaged.boosts[0]!['imported'] = bad
      expect(normalize(damaged as unknown as SidebarState).boosts[0]!.imported, JSON.stringify(bad)).toBeUndefined()
    }
    damaged.boosts[0]!['imported'] = { at: 5, author: `Al\nice${'x'.repeat(200)}` }
    const author = normalize(damaged as unknown as SidebarState).boosts[0]!.imported!.author
    expect(author).not.toContain('\n')
    expect(author.length).toBeLessThanOrEqual(80)
  })
})
