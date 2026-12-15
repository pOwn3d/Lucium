// The menu of the button « Plus d'actions » of the bar of a pane of a split view (context-menus.ts, kind `split`; `id` is the pane's tab). The bar of a pane
// is 28 px with the site's icon, its domain, « Agrandir », « Plus » and « Fermer » (SPEC § 18.5): every other control the strip of a pane had (back, forward,
// reload, the address, the page tools, the extensions) is here, in the blocks « Page » and « Outils de la page », for the pane that has the focus.

import type { MenuItemConstructorOptions } from 'electron'
import type { MenuTarget } from '@shared/ipc'
import { displayAddress } from '@shared/internal-page'
import { NOTES_LIST_REQUEST, showsNotesListButton } from '@shared/notes'
import { annotateToolbarFlag } from '@shared/page-annotate'
import { isPlusAnchor } from '@shared/plus-menu'
import { readableButtonMode } from '@shared/readable-mode'
import { activeTab, splitFor } from '@shared/sidebar'
import { zoomMark } from '@shared/site-zoom'
import { arrangementChoices, splitArrangement } from '@shared/split-grid'
import type { SplitView, TabItem } from '@shared/model'
import { workViewSaveRefusal } from '@shared/work-views'
import { t } from '@shared/i18n'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { block, entry, template, writeClipboard, type Block, type Item, type MenuContext } from './context-menu-kit'
import { navMenuItems } from './context-menu-toolbar'
import { notifyAnnotateRequest } from './page-annotate'
import { setReadableSite } from './page-commands'
import { readableSiteItems } from './readable-menu'

export function splitMenuItems(target: Extract<MenuTarget, { kind: 'split' }>, browser: Browser, store: StateStore, context: MenuContext): MenuItemConstructorOptions[] {
  const state = store.get()
  const act = (action: Parameters<Browser['dispatch']>[0]) => () => browser.dispatch(action)
  const split = splitFor(state, target.id)
  const tab = state.tabs.find((t) => t.id === target.id)
  if (!split || !tab) return []
  const at = split.tabIds.indexOf(tab.id)
  // A grid reads its panes left to right, then top to bottom: a pane moves to the left or to the right in that order.
  const horizontal = splitArrangement(split) !== 'vertical'
  return template(
    [
      // The page and its tools act on the page that has the focus: the bar selects its pane before it asks for this menu, and a pane that has not the
      // focus is not offered them (a forged request names another tab).
      ...(activeTab(state)?.id === tab.id ? pageBlocks(tab, target, browser, store) : []),
      block(t('ctx.bloc-ouvrir'), [entry('copy', { label: t('ctx.copier-le-lien'), click: () => writeClipboard(browser, browser.copyable(tab.url), () => undefined) })]),
      block(t('ctx.bloc-organiser'), [
        entry(horizontal ? 'left' : 'up', { label: horizontal ? t('ctx.deplacer-le-volet-vers-la-gauche') : t('ctx.deplacer-le-volet-vers-le-haut'), enabled: at > 0, click: act({ type: 'split/move', tabId: tab.id, direction: -1 }) }),
        entry(horizontal ? 'right' : 'down', { label: horizontal ? t('ctx.deplacer-le-volet-vers-la-droite') : t('ctx.deplacer-le-volet-vers-le-bas'), enabled: at < split.tabIds.length - 1, click: act({ type: 'split/move', tabId: tab.id, direction: 1 }) }),
        entry('split', {
          label: t('toolbar.ajouter-une-vue-scindee'),
          enabled: split.tabIds.length < 4,
          click: () => {
            browser.dispatch({ type: 'tab/select', id: tab.id })
            browser.openOverlay({ panel: 'commandbar', mode: 'split', initial: '' })
          }
        }),
        // « Disposition »: a row, a column or a grid, the one the split view is in checked; a grid needs three or four panes.
        dispositionItem(split, browser),
        // « Enregistrer comme vue de travail… »: the split view as it is on screen becomes a tile after the favourites. Only while the function is on, and
        // never in a private window, which keeps nothing; greyed out, with the reason, for a split view one of whose pages a view could not open again.
        ...(state.settings.workViewsEnabled && !browser.isPrivate() ? [saveAsWorkView(workViewSaveRefusal(state, split), () => browser.openOverlay({ panel: 'workview', splitId: split.id }))] : []),
        // Optional: the entry is there only while the setting that offers it is on.
        ...(state.settings.scrollSync
          ? [{ label: t('ctx.defilement-synchronise'), type: 'checkbox', checked: browser.isScrollSynced(split.id), click: () => browser.setScrollSynced(split.id, !browser.isScrollSynced(split.id)) } satisfies Item]
          : [])
      ]),
      block(t('ctx.bloc-retirer'), [entry('close', { label: t('ctx.separer-cet-onglet-de-la-vue-scindee'), click: act({ type: 'split/remove', tabId: tab.id }) })], true)
    ],
    context
  )
}

/** « Disposition »: a row, a column or a grid, the one the split view is in checked; a grid needs three or four panes. */
export function dispositionItem(split: SplitView, browser: Browser): Item {
  return entry('stack', {
    label: t('ctx.disposition'),
    submenu: arrangementChoices(split).map((choice): Item => ({ label: choice.label, type: 'radio', checked: choice.checked, enabled: choice.enabled, click: () => browser.dispatch({ type: 'split/layout', id: split.id, layout: choice.arrangement }) }))
  })
}

/** The entry « Enregistrer comme vue de travail… », greyed out with the reason the split view cannot be saved (`refusal`), when there is one. */
export function saveAsWorkView(refusal: string | null, click: () => void): Item {
  return entry('sparkle', { label: t('work-view.enregistrer-comme-vue-de-travail'), enabled: refusal === null, ...(refusal === null ? {} : { toolTip: refusal, sublabel: refusal }), click })
}

/**
 * « Page » (back, forward and the pages behind them, reload or stop, the address) and « Outils de la page » (annotate, the notes, the translation, the contrast, the site's panel, the
 * extensions, the zoom): what the strip of the focused pane drew as buttons, under the same conditions. `target.anchor` is the button « Plus » of the bar,
 * where the popover of the translation hangs from.
 */
function pageBlocks(tab: TabItem, target: Extract<MenuTarget, { kind: 'split' }>, browser: Browser, store: StateStore): Block[] {
  const state = store.get()
  const facts = browser.menuFacts()
  const privateWindow = browser.isPrivate()
  const readable = readableButtonMode(state.settings, tab, privateWindow, browser.isSystemDark())
  const zoom = zoomMark(state.settings, tab.url)
  const space = state.spaces.find((candidate) => candidate.id === tab.spaceId)
  // The extensions of the profile of the pane's space, as its strip showed them; a private window has none.
  const extensions = privateWindow || !space ? [] : browser.snapshot().extensions.filter((extension) => extension.profileId === space.profileId)
  const anchor = isPlusAnchor(target.anchor) ? target.anchor : null
  const tools: Item[] = [
    ...(annotateToolbarFlag(process.env).annotateEnabled === true ? [{ label: t('menu.annoter-cette-page'), click: () => notifyAnnotateRequest(browser.annotationSource()) } satisfies Item] : []),
    ...(showsNotesListButton(state.settings, privateWindow) ? [{ label: t('toolbar.toutes-les-notes'), click: () => browser.openOverlay(NOTES_LIST_REQUEST) } satisfies Item] : []),
    ...(facts.translate && anchor ? [{ label: t('translate.button-name'), click: () => browser.openOverlay({ panel: 'translatepop', anchor }) } satisfies Item] : []),
    ...(readable ? [{ label: t('menu.contraste-de-la-page-pour-ce-site'), submenu: readableSiteItems('toolbar', { settings: state.settings, url: tab.url, systemDark: browser.isSystemDark() }, (mode) => setReadableSite(browser, store, mode, tab)) } satisfies Item] : []),
    { label: t('menu.infos-et-reglages-du-site'), click: () => browser.openOverlay({ panel: 'site' }) },
    ...(zoom ? [{ label: t('ctx.taille-reelle-zoom', { mark: zoom }), click: () => browser.zoom(0) } satisfies Item] : []),
    ...(privateWindow
      ? []
      : [
          {
            label: t('menu.extensions'),
            submenu: [
              ...extensions.map((extension): Item => ({ label: extension.name, click: () => void browser.activateExtension(extension.id).catch((error: unknown) => console.error(`[menu] cannot open ${extension.name}:`, error)) })),
              ...(extensions.length > 0 ? [{ type: 'separator' } satisfies Item] : []),
              { label: t('menu.gerer-les-extensions'), click: () => browser.openOverlay({ panel: 'settings', pane: 'tools', anchor: 'extensions' }) }
            ]
          } satisfies Item
        ])
  ]
  // The pages a long press on Back or Forward listed: a submenu each, only when there is a page to go to (MENUS.md § 2.7).
  const history = (id: 'back' | 'forward', label: string): Item[] => {
    const pages = navMenuItems({ kind: 'nav', id }, browser)
    return pages.length > 0 ? [{ label, submenu: pages }] : []
  }
  return [
    block(t('ctx.bloc-page'), [
      entry('left', { label: t('menu.page-precedente'), enabled: facts.canGoBack, click: () => browser.nav('back') }),
      entry('right', { label: t('menu.page-suivante'), enabled: facts.canGoForward, click: () => browser.nav('forward') }),
      ...history('back', t('ctx.historique-precedent')),
      ...history('forward', t('ctx.historique-suivant')),
      facts.loading ? entry('close', { label: t('menu.arreter-le-chargement'), click: () => browser.nav('stop') }) : entry('reload', { label: t('menu.actualiser-la-page'), click: () => browser.nav('reload') }),
      entry('link', { label: t('ctx.modifier-l-adresse'), click: () => browser.openOverlay({ panel: 'commandbar', mode: 'current', initial: displayAddress(tab.url) }) })
    ]),
    block(t('ctx.bloc-outils-de-la-page'), tools)
  ]
}
