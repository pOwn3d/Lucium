// The frame of each panel of SPEC § 9, read in its source: its width, its icon, what stands in the header (the counter, the info button, the action),
// its filters, and the buttons of its foot. The table below is the table of § 9 (docs/refonte/SPEC.md, l. 408 to 431) cell by cell; the test fails when a
// panel's frame stops saying what the spec says. It reads the props of the opening tag of `ListPanel` / `Sheet`, it draws nothing: the panels need a
// snapshot, an API and a window that a unit test does not have. What it cannot see (how the rows look, a click) is the work of the panel's own tests.
//
// Not read here: « Téléchargements » (a popover of 320, not a sheet: it has no frame to read) and the width of « Découvrir Lucium » (its own layout, no
// `Sheet`); the foot of the latter is read as a source line.

import { describe, expect, it } from 'vitest'
import archiveSource from './Panels.tsx?raw'
import bookmarksSource from './Bookmarks.tsx?raw'
import cookiesSource from './CookieManager.tsx?raw'
import discoverSource from './Discover.tsx?raw'
import libraryFileSource from './FileLibrary.tsx?raw'
import managePanelsSource from './ManagePanels.tsx?raw'
import notesSource from './NotesPanel.tsx?raw'
import problemSource from './ProblemReport.tsx?raw'
import readLaterSource from './ReadLater.tsx?raw'
import sessionsSource from './Sessions.tsx?raw'
import shortcutSource from './ShortcutHelp.tsx?raw'
import whatsNewSource from './WhatsNewSheet.tsx?raw'

/** The props of the opening tag of the frame that holds `anchor`: each prop name, with the source text of its value. */
function frameProps(source: string, anchor: string): Map<string, string> {
  const at = source.indexOf(anchor)
  if (at < 0) throw new Error(`no ${anchor} in the source`)
  const start = Math.max(...['<ListPanel', '<SheetFrame', '<Sheet'].map((tag) => source.lastIndexOf(tag, at)))
  let depth = 0
  let end = start
  for (; end < source.length; end++) {
    const c = source[end]
    if (c === '{') depth++
    else if (c === '}') depth--
    else if (c === '>' && depth === 0 && source[end - 1] !== '=') break
  }
  // The comments between two props are not props.
  const tag = source.slice(start, end).replace(/^\s*\/\/.*$/gm, '')
  const props = new Map<string, string>()
  let i = tag.indexOf(' ')
  while (i < tag.length) {
    // A spread (`{...(cond ? { count } : {})}`) is skipped, braces and all.
    const spread = /^\s*\{/.exec(tag.slice(i))
    if (spread) {
      let d = 0
      let j = i + spread[0].length - 1
      for (; j < tag.length; j++) {
        if (tag[j] === '{') d++
        else if (tag[j] === '}' && --d === 0) break
      }
      i = j + 1
      continue
    }
    const named = /^\s*([A-Za-z]+)(=?)/.exec(tag.slice(i))
    if (!named) break
    i += named[0].length
    let value = ''
    if (named[2] === '=') {
      const open = tag[i]
      let j = i
      if (open === '{') {
        let d = 0
        for (; j < tag.length; j++) {
          if (tag[j] === '{') d++
          else if (tag[j] === '}' && --d === 0) break
        }
        value = tag.slice(i + 1, j)
        j++
      } else {
        j = tag.indexOf('"', i + 1) + 1
        value = tag.slice(i + 1, j - 1)
      }
      i = j
    }
    props.set(named[1]!, value)
  }
  return props
}

interface Cell {
  /** A text of the source that is in the frame of this panel and nowhere else. */
  anchor: string
  source: string
  /** The icon of the header. */
  icon: string
  /** 640 (the default of a list) or 880. */
  width: 640 | 760 | 880
  /** The props that must be set (the header's counter, its info button, its search, its filters, its main action). */
  has?: string[]
  /** The props that must not be set (§ 9 puts « — » in the cell). */
  lacks?: string[]
  /** The texts that the foot (left) holds: keys of the catalogue, or the data-action of a button. */
  footStart?: string[]
  /** The texts that the right of the foot holds, after « Fermer ». */
  footEnd?: string[]
}

const TABLE: Record<string, Cell> = {
  Historique: { anchor: 'icon="history"', source: managePanelsSource, icon: 'history', width: 640, has: ['count', 'search', 'filters'], lacks: ['primary'], footStart: ['history-days.effacer-une-periode'] },
  Archive: { anchor: "title={t('menu.archive')}", source: archiveSource, icon: 'archive', width: 640, has: ['count', 'search', 'filters'], lacks: ['primary'], footStart: ['panels.vider-l-archive', 'text-danger'] },
  'Liste de lecture': { anchor: "title={t('sidebar.bottom.reading-list')}", source: readLaterSource, icon: 'book', width: 640, has: ['count', 'tools'], lacks: ['filters'], footStart: ['read-later.tout-effacer', 'text-danger'] },
  Signets: { anchor: 'icon="bookmark"', source: bookmarksSource, icon: 'bookmark', width: 880, has: ['count', 'search', 'footOption', 'filters'], lacks: ['action'], footStart: ['import', 'export'] },
  Notes: { anchor: 'icon="document"', source: notesSource, icon: 'document', width: 640, has: ['count', 'search', 'primary'], lacks: ['footStart'] },
  Sessions: { anchor: 'icon="window"', source: sessionsSource, icon: 'window', width: 640, has: ['count', 'search'], lacks: ['filters', 'action'], footStart: ['sessions.reglages-des-copies'] },
  Bibliothèque: { anchor: 'icon="library"', source: libraryFileSource, icon: 'library', width: 640, has: ['count', 'search', 'filters'], lacks: ['action'], footStart: ['captures-folder'] },
  Cookies: { anchor: 'icon="cookie"', source: cookiesSource, icon: 'cookie', width: 640, has: ['count', 'tools'], lacks: ['filters'], footStart: ['cookie-manager.nettoyer-2', 'text-danger'] },
  Espaces: { anchor: 'icon="space"', source: managePanelsSource, icon: 'space', width: 640, has: ['count'], lacks: ['filters', 'search'], footStart: ['space-manage.nouvel-espace'] },
  Raccourcis: { anchor: 'icon="keyboard"', source: shortcutSource, icon: 'keyboard', width: 760, has: ['tools'], lacks: ['filters', 'count'], footStart: ['shortcut-help.modifier'] },
  Nouveautés: { anchor: 'icon="update"', source: whatsNewSource, icon: 'update', width: 880, has: ['tools'], lacks: ['filters'], footStart: ['discover.lien-nouveautes'] },
  'Signaler un problème': { anchor: 'icon="bug"', source: problemSource, icon: 'bug', width: 640, lacks: ['filters', 'count'], footStart: ['problem-report.copier', 'problem-report.enregistrer'], footEnd: ['templates.fermer', 'problem-report.ouvrir-la-page-communaute'] }
}

describe('the frames of the panels of SPEC § 9', () => {
  for (const [name, cell] of Object.entries(TABLE)) {
    it(`${name}: ${cell.width} wide, icon « ${cell.icon} », and the header, filters and foot of the table`, () => {
      const props = frameProps(cell.source, cell.anchor)
      expect(props.get('icon'), 'icon').toBe(cell.icon)
      // A list is 640 wide when it says nothing (the default of ListPanel); a sheet says it.
      expect(Number(props.get('width') ?? 640), 'width').toBe(cell.width)
      for (const prop of cell.has ?? []) expect(props.has(prop), `${prop} is set`).toBe(true)
      for (const prop of cell.lacks ?? []) expect(props.has(prop), `${prop} is not set`).toBe(false)
      // A foot given by a variable (`footStart={footStart}`) is read in the whole file.
      const read = (prop: string): string => {
        const value = props.get(prop) ?? ''
        return /^\s*[A-Za-z]+\s*$/.test(value) ? cell.source : value
      }
      for (const text of cell.footStart ?? []) expect(read('footStart'), `footStart holds ${text}`).toContain(text)
      for (const text of cell.footEnd ?? []) expect(read('actions'), `the right of the foot holds ${text}`).toContain(text)
    })
  }

  it('« Nouvelle note » is the one main action of Notes, in the foot after « Fermer »', () => {
    expect(frameProps(notesSource, 'icon="document"').get('primary')).toContain("t('notes.nouvelle-note')")
  })

  it('every destructive action of the foot is a red text button, never the main one', () => {
    for (const name of ['Archive', 'Liste de lecture', 'Cookies']) {
      const cell = TABLE[name]!
      const foot = frameProps(cell.source, cell.anchor).get('footStart') ?? ''
      const source = /^\s*[A-Za-z]+\s*$/.test(foot) ? cell.source : foot
      expect(source, name).toContain('variant="text-danger"')
    }
  })

  it('« Découvrir Lucium »: « Fermer » is in the header (the sheet is long), and the foot is the privacy note alone', () => {
    const header = discoverSource.slice(discoverSource.indexOf('<header className="dv-head">'), discoverSource.indexOf('</header>'))
    expect(header).toContain("t('templates.fermer')")
    const foot = discoverSource.slice(discoverSource.indexOf('<footer className="dv-foot-note">'), discoverSource.indexOf('</footer>'))
    expect(foot).toContain("t('discover.vie-privee')")
    expect(foot).not.toMatch(/<Button\b/)
  })
})
