// The small editors and the permission prompt as bubbles hung from the element that opened them, and the history under its filter:
// rendered to markup, with the interface's snapshot replaced by a small one (no window). What is measured is what a person finds on screen.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { HistoryEntry, PermissionRequest } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { historyList } from '@shared/history-days'
import { PERMISSION_ARM_MS } from '@shared/permissions'
import { setLanguage, t } from '@shared/i18n'

const ctx = { now: 1, newId: ((n = 0) => () => `id${++n}`)() }
const state = [{ type: 'tab/open', url: 'https://a.example.org/page' }, { type: 'favorite/add', url: 'https://fav.example.org/', title: 'Fav' }].reduce((acc, action) => reduce(acc, action as Action, ctx), createInitialState(ctx))

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => ({ state, windowName: 'Revue', runtime: { tabs: {} } }) }))

const { Sheet, AnchoredBubble } = await import('./templates')
const { HistoryPanel, HistoryView, TabEditor } = await import('./ManagePanels')
const { FavoriteEditor } = await import('./FavoriteEditor')
const { WindowName } = await import('./WindowName')
const { AutoReloadPanel } = await import('./AutoReloadPanel')
const { PermissionPrompt } = await import('./Panels')
const { Icon: UiIcon } = await import('./ui/Icon')

const html = (node: Parameters<typeof renderToStaticMarkup>[0]): string => renderToStaticMarkup(node)
const row = { x: 12, y: 300, width: 220, height: 32 }

describe('AnchoredBubble', () => {
  it('draws the panel with an arrow facing the element, transparent until it has been measured, on the side asked for', () => {
    const markup = html(createElement(AnchoredBubble, { anchor: row, side: 'right', children: createElement('p', null, 'panneau') }))
    expect(markup).toMatch(/^<div class="ab ab-right" style="left:0;top:0;opacity:0"><p>panneau<\/p><span class="ab-arrow"[^>]*aria-hidden="true"><\/span><\/div>$/)
  })

  it('is what a sheet becomes when it is given the element, and is not there without one (the centred sheet)', () => {
    const sheet = (props: object): string => html(createElement(Sheet, { title: 'Modifier', onCancel: () => undefined, ...props }))
    expect(sheet({ anchor: row, side: 'bottom' })).toMatch(/^<div class="ab ab-bottom"[^>]*><div class="lu lu-popover[^"]* sh"/)
    expect(sheet({})).toMatch(/^<div class="lu lu-scrim"><form class="lu lu-sheet sh"/)
  })
})

describe('the small editors', () => {
  const tabId = state.tabs[0]!.id
  const favoriteId = state.favorites[0]!.id

  it('the tab editor is a sheet with "Enregistrer" as its main action, the name focused, and a bubble beside the row when it has one', () => {
    const markup = html(createElement(TabEditor, { tabId, anchor: row }))
    expect(markup).toMatch(/^<div class="ab ab-right"/)
    expect(markup).toMatch(/class="lu lu-popover[^"]* sh[^"]* tab-editor"/)
    expect(markup).toMatch(/<button type="submit" class="lu lu-btn primary">Enregistrer<\/button>/)
    expect(markup).toMatch(/<input class="tk-field"[^>]*data-autofocus=""/)
    expect(markup).toContain('role="radiogroup"')
    expect(html(createElement(TabEditor, { tabId }))).toMatch(/^<div class="lu lu-scrim"><form class="lu lu-sheet sh[^"]* tab-editor"/)
  })

  it('opened on the icon, the focus starts on the icon and not on the name', () => {
    const markup = html(createElement(TabEditor, { tabId, focus: 'icon' }))
    expect(markup).toMatch(/<button[^>]*role="radio"[^>]*data-autofocus=""/)
    expect(markup).not.toMatch(/<input class="tk-field"[^>]*data-autofocus/)
  })

  it('the favourite, the window name and the automatic reload are sheets too, under the element that opened them or beside it', () => {
    expect(html(createElement(FavoriteEditor, { favoriteId, anchor: row }))).toMatch(/^<div class="ab ab-bottom".*Renommer le favori/)
    expect(html(createElement(WindowName, { anchor: row }))).toMatch(/^<div class="ab ab-bottom".*Nommer la fenêtre/)
    expect(html(createElement(AutoReloadPanel, { tabId, anchor: row }))).toMatch(/^<div class="ab ab-right".*Actualiser automatiquement/)
    expect(html(createElement(WindowName, {}))).toMatch(/^<div class="lu lu-scrim"><form class="lu lu-sheet sh[^"]*"/)
  })

  it('the automatic reload has no "Désactiver" while nothing is on, and its button says what it will do', () => {
    const markup = html(createElement(AutoReloadPanel, { tabId }))
    expect(markup).not.toContain('Désactiver')
    expect(markup).toContain(`>${t('auto-reload-panel.actualiser-toutes-les', { duration: t('auto-reload-panel.court-s', { count: 30 }) })}</button>`)
  })
})

describe('the permission popover', () => {
  // The site is set in the code face (mock-up W02): the sentences are compared without the tags around it.
  const ask = (props: Partial<PermissionRequest> = {}): string => html(createElement(PermissionPrompt, { request: { id: 'perm-1', origin: 'https://exemple.org', permission: 'geolocation', ...props } })).replace(/<\/?code>/g, '')

  // § 10: a popover under the address, 340 px, the title « {site} veut… », the page left undimmed, « Refuser » then « Autoriser » in its foot.
  it('is a popover under the toolbar that says « {site} veut… », with "Refuser" before "Autoriser" and the page left undimmed', () => {
    const markup = ask()
    expect(markup).toMatch(/^<div class="ab ab-bottom"/)
    expect(markup).toContain('class="lu lu-popover wide with-icon tiled"')
    expect(markup).not.toContain('scrim')
    expect(markup).toMatch(/<h2[^>]*>exemple\.org veut connaître votre position<\/h2>/)
    expect(markup.indexOf('Refuser')).toBeLessThan(markup.indexOf('Autoriser'))
    expect(markup.indexOf('lu-popover-foot')).toBeLessThan(markup.indexOf('Refuser'))
    expect(markup).toContain('<p class="lu-popover-help">Tant que l’onglet reste ouvert.</p>')
  })

  it('says one whole sentence of the catalogue, wherever the language puts the site, in the three languages', () => {
    expect(ask()).toMatch(/<h2[^>]*>exemple\.org veut connaître votre position<\/h2>/)
    for (const [language, title] of [['en', 'exemple.org wants to know your location'], ['es', 'exemple.org quiere conocer tu ubicación']] as const) {
      setLanguage(language)
      try {
        expect(ask()).toMatch(new RegExp(`<h2[^>]*>${title}</h2>`))
      } finally {
        setLanguage('fr')
      }
    }
  })

  it('draws the icon of what is asked for, and the plain one for the others', () => {
    const icon = (name: string): string => html(createElement(UiIcon, { name }))
    expect(ask({ permission: 'geolocation' })).toContain(icon('location'))
    expect(ask({ permission: 'media' })).toContain(icon('video'))
    expect(ask({ permission: 'notifications' })).toContain(icon('bell'))
    expect(ask({ permission: 'openExternal:zoommtg:', detail: 'zoommtg:' })).toContain(icon('external'))
    expect(ask({ permission: 'midi' })).toContain(icon('info'))
    expect(ask({ permission: 'midi' })).not.toContain('lu-popover-help')
  })

  // The bubble comes where a page can foresee, when the page chooses: a click that lands on « Autoriser » as it is drawn must not answer.
  it('does not let "Autoriser" answer as it appears: the button is off until the question has been on screen for a moment, "Refuser" is not', () => {
    const markup = ask()
    expect(markup).toMatch(/<button type="button" class="lu lu-btn secondary" aria-disabled="true">Autoriser/)
    expect(markup).toMatch(/<button type="button" class="lu lu-btn secondary" data-autofocus="true">Refuser/)
    expect(PERMISSION_ARM_MS).toBeGreaterThanOrEqual(400)
    const source = readFileSync(new URL('./Panels.tsx', import.meta.url), 'utf8')
    // The wait is one timer per question, and the answer itself is refused before it ends (Return in the bubble goes the same way as the button).
    expect(source).toContain('const timer = setTimeout(() => setArmedFor(request.id), PERMISSION_ARM_MS)')
    expect(source).toContain('const armed = armedFor === request.id')
    expect(source).toContain('if (allow && !armed) return')
  })

  // The yes of an unticked box is held for the tab that asked and goes with its page: the button names it. A private tab keeps nothing, so its button stays plain.
  it('names the yes that is held for the tab only: "Autoriser cette fois", in both languages, and the plain word where nothing is held', () => {
    expect(ask()).toMatch(/class="lu lu-btn secondary"[^>]*>Autoriser cette fois</)
    expect(ask({ ephemeral: true })).toMatch(/class="lu lu-btn secondary"[^>]*>Autoriser</)
    expect(ask({ permission: 'openExternal' })).toMatch(/class="lu lu-btn secondary"[^>]*>Autoriser</)
    setLanguage('en')
    try {
      expect(ask()).toMatch(/class="lu lu-btn secondary"[^>]*>Allow this time</)
    } finally {
      setLanguage('fr')
    }
  })

  it('offers "Se souvenir pour ce site" never ticked in advance', () => {
    const markup = ask()
    expect(markup).toContain('<label class="lu lu-check"><input type="checkbox"/>Se souvenir pour ce site</label>')
    expect(markup).not.toContain('checked')
  })

  // « Ouvrir dans <application> ? »: the box keeps the yes for the links of this type from this site, and is never ticked in advance.
  it('offers "Toujours ouvrir les liens de ce type depuis ce site" for a link to another application that a click explains, in both languages', () => {
    const markup = ask({ permission: 'openExternal:zoommtg:', detail: 'zoommtg:' })
    expect(markup).toMatch(/<h2[^>]*>exemple\.org veut ouvrir une application externe \(zoommtg:\)<\/h2>/)
    expect(markup).toContain('<label class="lu lu-check"><input type="checkbox"/>Toujours ouvrir les liens de ce type depuis ce site</label>')
    expect(markup).not.toContain('Se souvenir pour ce site')
    expect(markup).not.toContain('checked')
    setLanguage('en')
    expect(ask({ permission: 'openExternal:zoommtg:', detail: 'zoommtg:' })).toContain('Always open links of this type from this site</label>')
    setLanguage('fr')
  })

  it('does not offer it for a private tab, nor for a scheme that never leaves the browser', () => {
    expect(ask({ permission: 'openExternal:zoommtg:', detail: 'zoommtg:', ephemeral: true })).not.toContain('lu-check')
    expect(ask({ permission: 'openExternal:file:', detail: 'file:' })).not.toContain('lu-check')
  })

  it('does not offer to remember what cannot be kept: a private tab, a scheme asked each time, an origin that is no website', () => {
    expect(ask({ ephemeral: true })).not.toContain('lu-check')
    expect(ask({ permission: 'openExternal', detail: 'mailto:' })).not.toContain('lu-check')
    expect(ask({ origin: 'file://' })).not.toContain('lu-check')
  })

  // Escape and a click outside refuse, as the bubble did: the request is never left open by a key. Since the redesign both go through the
  // `onClose` of the popover (ui/surfaces.tsx); permission-prompt-leave.test.ts presses them on the mounted prompt.
  it('refuses on Escape and on a click outside, and says what it is to the screen readers', () => {
    const source = readFileSync(new URL('./Panels.tsx', import.meta.url), 'utf8')
    expect(source).toContain('onClose={() => answer(false)}')
    expect(ask()).toContain('role="dialog"')
  })
})

describe('the history under its filter', () => {
  const at = (day: number, hour: number): number => new Date(2026, 9, day, hour, 30).getTime()
  const page = (url: string, title: string, time: number): HistoryEntry => ({ url, title, visitCount: 1, lastVisitAt: time })
  const found = [page('https://a.example.org/', 'Tableau de bord', at(28, 15)), page('https://b.example.org/', 'Notes', at(28, 9)), page('https://c.example.org/', 'Météo', at(27, 18))]
  const noop = (): void => undefined
  const view = (hidden: string[] = [], query = '', chosen: 'today' | 'all' | null = null): string =>
    html(createElement(HistoryView, { list: historyList(found, new Set(hidden), chosen, query !== '', at(28, 16)), query, now: at(28, 16), onOpen: noop, onForget: noop }))

  it('lists the pages of today, with their time, and no column of days (SPEC § 9: the filter « Aujourd’hui · Tout » replaces it)', () => {
    const markup = view()
    expect(markup).toContain('Tableau de bord')
    expect(markup).toContain('15:30')
    expect(markup).not.toContain('Météo')
    expect(markup).not.toContain('hist-days')
    expect(markup).not.toContain('hist-cols')
  })

  it('groups every page under its day under « Tout », says the date on each line of a search, and names each page\'s "Oublier"', () => {
    const all = view([], '', 'all')
    expect(all.indexOf('<h3>Aujourd’hui</h3>')).toBeGreaterThan(-1)
    expect(all.indexOf('<h3>Aujourd’hui</h3>')).toBeLessThan(all.indexOf('<h3>Hier</h3>'))
    expect(all.indexOf('<h3>Hier</h3>')).toBeLessThan(all.indexOf('Météo'))
    expect(all).not.toContain('27 oct.')
    const searched = view([], 'a')
    expect(searched).not.toContain('<h3>')
    expect(searched).toContain('27 oct. 18:30')
    for (const markup of [all, searched]) {
      expect(markup).toContain('Météo')
      // Each « Oublier » says which page it forgets (row-button-names.test.ts): the visible word, then the title of the page.
      expect(markup).toMatch(/<button type="button" class="tk-btn quiet small" aria-label="Oublier[^"]*Météo">Oublier<\/button>/)
    }
  })

  it('does not draw a page that is waiting to be forgotten, and says so when nothing is left', () => {
    expect(view(['https://b.example.org/'])).not.toContain('Notes')
    const none = html(createElement(HistoryView, { list: historyList([], new Set(), null, false, at(28, 16)), query: '', onOpen: noop, onForget: noop }))
    // The empty state of the redesign (handoff § 4.13): a title and one sentence, not a bare line.
    expect(none).toContain('<b>Aucune page visitée</b><p>Les pages que vous ouvrez s’afficheront ici.</p>')
    expect(html(createElement(HistoryView, { list: historyList([], new Set(), null, true, at(28, 16)), query: 'zzz', onOpen: noop, onForget: noop }))).toContain('Aucun résultat.')
  })

  it('draws a skeleton and no list until the search has answered', () => {
    const markup = html(createElement(HistoryPanel))
    expect(markup).toContain('aria-busy="true"')
    expect(markup).toContain('Chargement…')
    expect(markup).not.toContain('hist-pages')
  })
})
