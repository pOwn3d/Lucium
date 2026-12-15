// The Tweaks of the community in the settings: the drop zone, the import sheet and the line of an imported Tweak. The components are drawn with the real
// code (no window); the two steps of a dropped file are played against a bridge that records what was asked of the shell.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CommunityPreview, CommunityRead } from '@shared/boost-community'
import { frenchSpaces } from '@shared/french-typography'
import { setLanguage, t } from '@shared/i18n'
import type { Boost } from '@shared/model'
import { NEUTRAL_TINT } from '@shared/model'
import type { BoostShareRequest, ShareReply } from '@shared/boost-share'
import css from './community-import.css?raw'

vi.mock('./api', () => ({ api: () => ({ dispatch: () => Promise.resolve() }) }))

import { CommunityDropZone, CommunityImportSheet, ImportedMenu, importTaken, importedLine, readDropped, readOpened } from './CommunityImport'

setLanguage('fr')
afterEach(() => vi.restoreAllMocks())

const PREVIEW: CommunityPreview = {
  name: 'Colonne calme',
  about: { description: 'Une colonne de lecture plus calme.', author: 'Alice', license: 'CC0-1.0' },
  targets: [{ host: 'example.com', sensitive: false }],
  changes: ['Une feuille de style (1 ligne)', 'Zoom à 120 %'],
  css: 'body { max-width: 40em }',
  cssLines: 1,
  previewCss: 'body { max-width: 40em }',
  caution: null,
  warnings: [],
  startsEnabled: false
}
const READ = (over: Partial<CommunityPreview> = {}): CommunityRead => ({ preview: { ...PREVIEW, ...over }, digest: 'a'.repeat(64) })
const sheet = (read: CommunityRead = READ()): string => renderToStaticMarkup(createElement(CommunityImportSheet, { read, busy: false, onCancel: () => {}, onImport: () => {} }))

/** A bridge that records the requests and answers them with `reply` (or fails). */
function bridge(path: string, reply: ShareReply | Error) {
  const asked: BoostShareRequest[] = []
  return {
    asked,
    pathOfDroppedFile: () => path,
    boostShare: async (request: BoostShareRequest): Promise<ShareReply> => {
      asked.push(request)
      if (reply instanceof Error) throw reply
      return reply
    }
  }
}
const FILE = {} as File

describe('the drop zone', () => {
  const zone = (disabled: boolean): string => renderToStaticMarkup(createElement(CommunityDropZone, { disabled }))

  it('says what to do, in a button that a click answers too, and takes only a file of Tweaks', () => {
    const html = zone(false)
    expect(html).toContain(t('community-import.drop-title'))
    expect(html).toContain('class="ci-drop"')
    expect(html).toContain('accept=".lucium-boost"')
    expect(html).not.toContain('aria-disabled')
    expect(html).not.toContain('role="alert"')
  })

  it('is off when sharing is off or the window is private', () => {
    expect(zone(true)).toContain('aria-disabled="true"')
  })

  it('draws the rest state dashed at 96 px and the state over a file with a plain 2 px accent contour', () => {
    expect(css).toMatch(/\.ci-drop \{[^}]*height: 96px[^}]*border: 1px dashed var\(--ligne-forte\)[^}]*border-radius: var\(--r-grand\)/)
    expect(css).toMatch(/\.ci-drop\[data-over\] \{[^}]*border: 2px solid var\(--accent\)[^}]*background: var\(--accent-doux\)/)
  })
})

describe('a file that is dropped', () => {
  const GOOD = '/Users/me/Downloads/calme.lucium-boost'

  it('goes to the shell by its path only, and opens the sheet with what the shell read', async () => {
    const b = bridge(GOOD, { ok: true, message: '', community: READ() })
    const result = await readDropped(b, FILE)
    expect(result).toEqual({ taken: { path: GOOD, community: READ() } })
    expect(b.asked).toEqual([{ kind: 'read-community-file', path: GOOD }])
  })

  it.each([['an item that is not a file of the disk', ''], ['a file that is not a Tweak file', '/Users/me/Downloads/photo.png'], ['a relative path', 'calme.lucium-boost']])('refuses %s as not a Lucium Tweak, and asks the shell nothing', async (_what, path) => {
    const b = bridge(path, { ok: true, message: '', community: READ() })
    expect(await readDropped(b, FILE)).toEqual({ refusal: frenchSpaces('Ce fichier n’est pas une retouche Lucium') })
    expect(b.asked).toEqual([])
  })

  it('shows the reason the shell gives for a file it refuses, whole', async () => {
    const reason = frenchSpaces('Ce fichier contient du JavaScript ou une adresse externe : il ne peut pas être importé.')
    expect(await readDropped(bridge(GOOD, { ok: false, message: reason }), FILE)).toEqual({ refusal: reason })
  })

  it('says the sharing failed, and writes why, when the request itself fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await readDropped(bridge(GOOD, new Error('closed')), FILE)).toEqual({ refusal: t('boost-share-settings.le-partage-a-echoue') })
    expect(error).toHaveBeenCalledWith('[boost] reading a community file failed:', expect.any(Error))
  })

  it('is imported with the digest of what the sheet showed, and with the switch as the person left it', async () => {
    const taken = { path: GOOD, community: READ() }
    const b = bridge(GOOD, { ok: true, message: 'ok', boostId: 'x' })
    expect(await importTaken(b, taken, false)).toBeNull()
    expect(await importTaken(b, taken, true)).toBeNull()
    expect(b.asked).toEqual([
      { kind: 'import-community-file', path: GOOD, digest: 'a'.repeat(64), activate: false },
      { kind: 'import-community-file', path: GOOD, digest: 'a'.repeat(64), activate: true }
    ])
  })

  it('brings back the sentence of a refused import, or says it failed', async () => {
    const taken = { path: GOOD, community: READ() }
    expect(await importTaken(bridge(GOOD, { ok: false, message: 'Le fichier a changé' }), taken, false)).toBe('Le fichier a changé')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await importTaken(bridge(GOOD, new Error('closed')), taken, false)).toBe(t('boost-share-settings.le-partage-a-echoue'))
  })
})

describe('a file the system opened', () => {
  const GOOD = '/Users/me/Downloads/calme.lucium-boost'

  it('asks the shell with one word, and opens the sheet on what it read, with the path it kept', async () => {
    const b = bridge(GOOD, { ok: true, message: '', community: READ(), openedPath: GOOD })
    expect(await readOpened(b)).toEqual({ taken: { path: GOOD, community: READ() } })
    expect(b.asked).toEqual([{ kind: 'take-opened-file' }])
  })

  it('does nothing when no file waits', async () => {
    expect(await readOpened(bridge(GOOD, { ok: false, message: '', cancelled: true }))).toBeNull()
  })

  it('says the reason of a refused file in the banner, whole', async () => {
    const reason = frenchSpaces('Ce fichier contient du JavaScript ou une adresse externe : il ne peut pas être importé.')
    expect(await readOpened(bridge(GOOD, { ok: false, message: reason, openedPath: GOOD }))).toEqual({ refusal: reason })
  })

  it('says the sharing failed, and writes why, when the request itself fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await readOpened(bridge(GOOD, new Error('closed')))).toEqual({ refusal: t('boost-share-settings.le-partage-a-echoue') })
    expect(error).toHaveBeenCalledWith('[boost] reading the opened community file failed:', expect.any(Error))
  })
})

describe('the import sheet', () => {
  it('names the Tweak and its author, says it is not verified, and shows the licence and the description', () => {
    const html = sheet()
    expect(html).toContain('Colonne calme')
    expect(html).toContain('par Alice')
    expect(html).toContain(t('community-import.unverified'))
    expect(html).toContain('CC0-1.0')
    expect(html).toContain('Une colonne de lecture plus calme.')
    expect(html).toContain('data-width="440"')
  })

  it('previews the Tweak in a sandboxed frame without script, switchable between before and after', () => {
    const html = sheet()
    expect(html).toContain('<iframe')
    expect(html).toMatch(/sandbox=""/)
    expect(html).not.toContain('allow-scripts')
    expect(html).toContain('role="radiogroup"')
    expect(html).toContain(t('community-import.before'))
    expect(html).toContain(t('community-import.after'))
    // The stylesheet of the file is in the frame at first (« Après »).
    expect(html).toContain('max-width: 40em')
  })

  it('lists what the Tweak changes, and offers the whole CSS on request, not drawn at first', () => {
    const html = sheet()
    expect(html).toContain('Zoom à 120 %')
    expect(html).toContain(t('community-import.show-css'))
    expect(html).not.toContain('class="ci-css"')
    expect(sheet(READ({ css: '', cssLines: 0 }))).not.toContain(t('community-import.show-css'))
  })

  it('has its switch off, the way out first and « Importer » last, the way out taking the focus', () => {
    const html = sheet()
    expect(html).toMatch(/role="switch"[^>]*aria-checked="false"/)
    const buttons = html.match(/<button[^>]*data-action="(?:cancel|import)"[^>]*>/g) ?? []
    expect(buttons).toHaveLength(2)
    expect(buttons[0]).toContain('data-action="cancel"')
    expect(buttons[0]).toContain('data-autofocus')
    expect(buttons[1]).toContain('data-action="import"')
    expect(buttons[1]).not.toContain('data-autofocus')
  })

  it('shows no warning for a site that is not sensitive, and the warning with the site and its tag for a sensitive one', () => {
    expect(sheet()).not.toContain('lu-banner')
    const html = sheet(READ({ caution: 'sensitive', targets: [{ host: 'paypal.com', sensitive: true }] }))
    expect(html).toContain('lu-banner attention')
    expect(html).toContain(frenchSpaces('Cette retouche modifie l’apparence de paypal.com. Une retouche peut masquer ou imiter des éléments de la page. Importez-la seulement si vous faites confiance à sa source.'))
    expect(html).toContain(t('community-import.sensitive'))
  })

  it('warns for a Tweak that aims at a very large number of sites, without naming a site', () => {
    const html = sheet(READ({ caution: 'broad' }))
    expect(html).toContain(t('community-import.caution-broad'))
    expect(html).not.toContain(t('community-import.sensitive'))
  })

  it('names one site, in the singular, on one line, tagged only when that site is a sensitive one', () => {
    const html = sheet(READ({ targets: [{ host: 'shop.example.com', sensitive: false }] }))
    expect(html).toContain(frenchSpaces('Site visé (et ses sous-domaines)'))
    expect(html).not.toContain('Sites visés')
    expect(html.match(/class="ci-site"/g)).toHaveLength(1)
    expect(html).toContain('shop.example.com')
    expect(html).not.toContain(t('community-import.sensitive'))
    expect(html).not.toContain('Afficher')
    const sensitive = sheet(READ({ caution: 'sensitive', targets: [{ host: 'paypal.com', sensitive: true }] }))
    expect(sensitive.match(/class="ci-site"/g)).toHaveLength(1)
    expect(sensitive).toContain(t('community-import.sensitive'))
  })

  it('shows five sites, and folds the others behind « Afficher les n autres »', () => {
    const many = Array.from({ length: 8 }, (_, n) => ({ host: `site${n}.example.com`, sensitive: false }))
    const html = sheet(READ({ targets: many }))
    for (const site of many.slice(0, 5)) expect(html).toContain(site.host)
    for (const site of many.slice(5)) expect(html).not.toContain(site.host)
    expect(html).toContain('Afficher les 3 autres')
    expect(sheet(READ({ targets: many.slice(0, 5) }))).not.toContain('Afficher')
  })

  it('says what to read twice, one banner for each', () => {
    const html = sheet(READ({ warnings: ['Le CSS contient des caractères invisibles'] }))
    expect(html).toContain('Le CSS contient des caractères invisibles')
    expect(html).toContain('lu-banner attention')
  })
})

describe('the line of an imported Tweak', () => {
  const imported: Boost = { id: 'c-1', name: 'Colonne calme', host: 'example.com', enabled: false, css: '', js: '', zoom: 1, zap: [], tint: NEUTRAL_TINT, imported: { at: Date.UTC(2026, 11, 15, 12), author: 'Alice' } }

  it('says the day, the author, and that nobody checked', () => {
    expect(importedLine(imported.imported!)).toBe(frenchSpaces('Importée le 15 décembre 2026 · par Alice, non vérifié'))
  })

  it('is written in the language of the window', () => {
    setLanguage('en')
    try {
      expect(importedLine(imported.imported!)).toBe('Imported on 15 December 2026 · by Alice, unverified')
    } finally {
      setLanguage('fr')
    }
  })

  it('has a menu button named after the Tweak, with « Supprimer… » behind it, and nothing open at first', () => {
    const html = renderToStaticMarkup(createElement(ImportedMenu, { boost: imported }))
    expect(html).toContain(`aria-label="${frenchSpaces('Plus d’actions : Colonne calme')}"`)
    expect(html).not.toContain('role="menu"')
    expect(html).not.toContain('role="alertdialog"')
  })
})
