// The menus of the buttons of the toolbar (context-menus.ts): the pages behind back and forward (kind `nav`) and the actions of « Plus d'actions » (kind `toolbar`).
// The extensions have a popover of their own (renderer/ExtensionsPopover.tsx), not a menu.

import type { BrowserWindow, MenuItemConstructorOptions } from 'electron'
import type { MenuTarget } from '@shared/ipc'
import { activeTab } from '@shared/sidebar'
import { t } from '@shared/i18n'
import { effectiveAccelerator } from '@shared/keybindings'
import { NOTES_LIST_REQUEST } from '@shared/notes'
import { annotateToolbarFlag } from '@shared/page-annotate'
import { PLATFORM_FACTS, platformOf } from '@shared/platform'
import { isPdfViewerUrl } from '@shared/pdf-viewer'
import { canRead } from '@shared/reader'
import { localStripAddress } from '@shared/local-site'
import { hasSiteCache } from '@shared/toolbar-layout'
import { siteActions, type SiteActionId } from '@shared/site-actions'
import { textWindow } from './text-translate-window'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { captureActivePage } from './capture'
import { showCapturesFolder } from './context-menu-parts'
import { notifyAnnotateRequest } from './page-annotate'
import { sharePage, viewSource } from './page-commands'
import { hasShareMenu } from './share-menu'

/** An entry with the icon of the family the drawn menu puts before its label (page-menu.ts `MENU_GLYPHS`); the system's menu ignores it. */
type Item = MenuItemConstructorOptions & { glyph?: string; help?: string; foot?: boolean }

/** The most pages the menu of back or forward lists (MENUS.md § 2.7). */
export const NAV_MENU_MAX = 15

/** Long press on back or forward: the page history of the current tab. Without one, no menu at all, not a greyed « Aucune page précédente » (§ 2.7). */
export function navMenuItems(target: Extract<MenuTarget, { kind: 'nav' }>, browser: Browser): MenuItemConstructorOptions[] {
  return browser
    .navigationHistory(target.id)
    .slice(0, NAV_MENU_MAX)
    .map((entry): MenuItemConstructorOptions => ({
      label: (entry.title || entry.url).slice(0, 70),
      sublabel: entry.title ? entry.url.replace(/^https?:\/\//, '').slice(0, 60) : undefined,
      click: () => browser.goToHistoryIndex(entry.index)
    }))
}

// The button « Plus d'actions » (…) of the toolbar: the actions of the page, as a list (SPEC § 19.9); the site panel (the shield) shows the same ones as tiles.
// The entries come from the main process's own state (the tab on screen), never from the request. The page it acts on is the tab on screen.
export function moreMenuItems(target: Extract<MenuTarget, { kind: 'toolbar' }>, browser: Browser, store: StateStore, win?: BrowserWindow): Item[] {
  const state = store.get()
  const tab = activeTab(state)
  if (tab === undefined) return []
  const platform = platformOf(process.platform)
  const acc = (id: string): string | undefined => effectiveAccelerator(id, state.settings.keyBindings, platform)
  const report = (what: string) => (error: unknown) => console.error(`[menu] ${what} failed:`, error instanceof Error ? error.message : String(error))
  // An address that is not a URL has no site to retouch.
  const host = URL.canParse(tab.url) ? new URL(tab.url).hostname : ''
  const entries = siteActions({
    url: tab.url,
    host,
    privateTab: tab.private === true,
    privateWindow: browser.isPrivate(),
    settings: state.settings,
    shareSheet: PLATFORM_FACTS[platform].shareSheet && hasShareMenu(),
    imageText: PLATFORM_FACTS[platform].imageText,
    annotateEnabled: annotateToolbarFlag(process.env).annotateEnabled === true
  })
  const page = /^https?:/i.test(tab.url) ? tab.url : null
  // The capture menu is drawn as actions with a line of help and their keys (design K01, K02); the system's menu, where Lucium draws none, shows the labels alone.
  // The Chromium viewer of a PDF cannot be scrolled and joined from outside: « page entière » is greyed out there, with the reason in place of its help.
  // The tab keeps the address of the document (http://…/doc.pdf) while the viewer is a frame of it: the frame says so, the address only when it is the viewer's own.
  const onPdf = browser.showsPdf(tab.id) === true || isPdfViewerUrl(tab.url)
  const capture: Item[] = [
    { label: t('cmd.capturer-une-zone'), glyph: 'capture-area', help: t('capture-menu.zone-aide'), accelerator: acc('captureRegion'), click: () => browser.openOverlay({ panel: 'capture' }) },
    { label: t('menu.capturer-la-partie-visible'), glyph: 'capture-visible', help: t('capture-menu.visible-aide'), accelerator: acc('captureVisible'), click: () => void captureActivePage(browser, false).catch(report('capture')) },
    {
      label: t('menu.capturer-la-page-entiere'),
      glyph: 'capture-page',
      help: onPdf ? t('capture-menu.page-pdf') : t('capture-menu.page-aide'),
      accelerator: acc('captureFull'),
      enabled: !onPdf,
      click: () => void captureActivePage(browser, true).catch(report('full-page capture'))
    },
    { type: 'separator' },
    { label: t('file-library.ouvrir-le-dossier-des-captures'), glyph: 'folder', click: () => showCapturesFolder(browser) },
    { label: t('capture-menu.pied'), foot: true, enabled: false }
  ]
  if (target.id === 'capture') return capture
  if (target.id !== 'more') return []
  const item = (id: SiteActionId): Item => {
    switch (id) {
      case 'find':
        return { label: t('cmd.rechercher-dans-la-page'), glyph: 'search', accelerator: acc('find'), click: () => browser.openOverlay({ panel: 'find' }) }
      case 'translate':
        return { label: t('translate.translate'), glyph: 'translate', click: () => browser.openOverlay({ panel: 'translate' }) }
      case 'translate-text':
        return { label: t('cmd.traduire-du-texte'), glyph: 'translate', click: () => textWindow()?.open('', null, browser.isPrivate(), store.get().activeSpaceId) }
      case 'translate-zone':
        return { label: t('cmd.traduire-une-zone'), glyph: 'capture-area', click: () => browser.openOverlay({ panel: 'capture', translate: true }) }
      case 'capture':
        return { label: t('toolbar.capturer'), glyph: 'capture', submenu: capture }
      case 'annotate':
        return { label: t('toolbar.annoter-la-page-titre'), glyph: 'annotate', click: () => notifyAnnotateRequest(browser.annotationSource()) }
      case 'json':
        return { label: t('json-panel.titre'), glyph: 'json', accelerator: acc('jsonFormatter'), click: () => browser.openOverlay({ panel: 'json' }) }
      case 'tweak':
        return { label: t('toolbar.retoucher-ce-site'), glyph: 'brush', click: () => browser.openOverlay({ panel: 'boost', host }) }
      case 'share':
        return { label: t('toolbar.partager'), glyph: 'share', accelerator: acc('share'), click: () => win !== undefined && sharePage(browser, store, win) }
      case 'notes':
        return { label: t('toolbar.toutes-les-notes'), glyph: 'document', click: () => browser.openOverlay(NOTES_LIST_REQUEST) }
      case 'split':
        return { label: t('toolbar.ajouter-une-vue-scindee'), glyph: 'split', click: () => browser.openOverlay({ panel: 'commandbar', mode: 'split', initial: '' }) }
      case 'qr':
        return { label: t('menu.code-qr-de-cette-page'), glyph: 'qr', enabled: page !== null, click: () => page !== null && browser.openOverlay({ panel: 'qr', text: page }) }
    }
  }
  const items = entries.map((entry): Item => (entry === 'separator' ? { type: 'separator' } : item(entry)))
  // What the toolbar can take off, or gives up in a narrow window, stays reachable here (not in `siteActions`: they are no tiles of the site panel). One
  // entry with a submenu, so that the list stays short.
  const givenUp: Item[] = [
    { label: t('toolbar.vider-le-cache-et-recharger'), glyph: 'cache-clear', accelerator: acc('clearSiteCache'), enabled: hasSiteCache(tab.url), click: () => browser.nav('purge') },
    { label: t('toolbar.telechargements'), glyph: 'download', click: () => browser.openOverlay({ panel: 'downloads' }) },
    { label: t('menu.mode-lecture'), glyph: 'reader', accelerator: acc('readerMode'), enabled: canRead(tab.url), click: () => void browser.toggleReader().catch(report('reader mode')) },
    { label: t('toolbar.ouvrir-en-fenetre-flottante'), glyph: 'mini-window', enabled: browser.callEntry(tab.id) !== null, click: () => browser.nav('float') }
  ]
  // The tools of the strip under local sites, which is off by default: here for every page of the web.
  const onWeb = { enabled: page !== null }
  const development: Item[] = [
    { label: t('local-site.outils-de-developpement'), glyph: 'code', accelerator: acc('devTools'), click: () => browser.devTools('tools') },
    { label: t('menu.afficher-la-source'), accelerator: acc('viewSource'), ...onWeb, click: () => viewSource(browser, store) },
    { label: t('local-site.recharger-sans-le-cache'), glyph: 'reload', accelerator: acc('hardReload'), ...onWeb, click: () => browser.hardReload() },
    // Erasing cannot be undone: the sheet asks what to erase, the menu erases nothing itself.
    { label: t('menu.effacer-les-donnees-du-site'), glyph: 'trash', ...onWeb, click: () => browser.openOverlay({ panel: 'sitedata' }) },
    { label: t('local-site.copier-l-adresse'), glyph: 'copy', ...onWeb, click: () => void browser.copyUrl('plain', localStripAddress(tab.url)).catch(report('copy the address')) }
  ]
  items.push({ label: t('toolbar.developpement'), glyph: 'code', submenu: development })
  items.push({ label: t('toolbar.autres-actions'), submenu: givenUp })
  // A private window writes no setting of its own: the bar is arranged from a normal one.
  if (browser.isPrivate()) return items
  return [...items, { type: 'separator' }, { label: t('toolbar-layout.menu'), click: () => browser.openOverlay({ panel: 'toolbarlayout' }) }]
}
