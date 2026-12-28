// The menus of the bar about the page on screen and the data of the user (docs/refonte/MENUS.md § 3): Page (share, capture, save, translate, read later…),
// Historique (what the person has been through: history, archive, downloads, reading list), and Outils (notes, bookmarks, passwords, the data of the site,
// the tools). They hold the entries that File, View and Archive used to mix in one list of fifty: each entry is the one it was, with its key and its greying.
// Built from what menu-bar-kit.ts reads once for the whole bar.

import type { MenuItemConstructorOptions } from 'electron'
import { activeTab } from '@shared/sidebar'
import { isReadLaterUrl } from '@shared/read-later'
import { isBookmarkUrl } from '@shared/bookmarks'
import { summaryAvailable, summaryGreyed } from '@shared/ollama'
import { PAGE_TOGGLE_SHORTCUT } from '@shared/page-annotate'
import { favoritesOfSpace } from '@shared/favorite-scope'
import { NEW_NOTE_REQUEST } from '@shared/notes'
import { otherBrowserAddress } from '@shared/other-browser'
import { hostnameOf } from '@shared/url'
import { t } from '@shared/i18n'
import { pendingReminderItems, reminderPresetItems } from './reminder-menu'
import { webToolsFileItems, webToolsJsonItems } from './web-tools-menu'
import { getPasswordService } from './password-service'
import { captureActivePage, captureActivePagePortrait } from './capture'
import { sharePage } from './page-commands'
import { openInOtherBrowser } from './other-browser'
import type { MenuBarKit } from './menu-bar-kit'

/** Page: what is done with the page on screen. Nothing here is about the window or the tabs. */
export function pageMenu({ browser, store, actions, options, state, platform, acc, onTab, page, tabNow, report, withTab, toolsMenu }: MenuBarKit): MenuItemConstructorOptions {
  const webAppsOn = options.private !== true && state().settings.webAppWindows
  const bookmarksOn = options.private !== true && state().settings.bookmarkManager
  // The favourite of the page on screen, in the profile of its space (the same rule as the right click of a tab).
  const favorite = tabNow && options.private !== true ? favoritesOfSpace(state(), tabNow.spaceId).find((f) => f.url === tabNow.url) : undefined
  const remindersOn = options.private !== true && state().settings.tabReminders
  // Optional: the page summary. Its entries are hidden while the model is not ready (shared/ollama.ts `summaryAvailable`). With Ollama on this
  // Mac the page text stays here, so a private or a guest window has them too; with Ollama on another computer it has none.
  const summaryOn = summaryAvailable(state().settings, options.private === true)
  // In a normal window the menu is one for all its tabs: for a private tab on screen whose text would leave the Mac, the entries are greyed out.
  const onSummary = { enabled: tabNow !== undefined && !summaryGreyed(state().settings, tabNow.private === true) }
  return {
    label: t('menu.page'),
    submenu: [
      ...(platform.facts.shareSheet ? [{ label: t('menu.partager'), accelerator: acc('share'), enabled: page !== null, click: () => sharePage(browser, store, actions.window()) }] : []),
      // Not in a guest window; greyed out under a lock (a private window left alone covers itself without the menu being locked).
      ...(browser.isGuest()
        ? []
        : [{ label: t('menu.ouvrir-dans-un-autre-navigateur'), enabled: tabNow !== undefined && !browser.isTabLocked(tabNow) && otherBrowserAddress(tabNow.url) !== null, click: withTab((tab) => void openInOtherBrowser(browser, actions.window(), tab)) }]),
      { type: 'separator' },
      {
        label: t('menu.capturer-le-menu'),
        submenu: [
          { label: t('menu.capturer'), accelerator: acc('captureRegion'), ...onTab, click: () => browser.openOverlay({ panel: 'capture' }) },
          { label: t('menu.capturer-la-partie-visible'), accelerator: acc('captureVisible'), ...onTab, click: () => void captureActivePage(browser, false).catch(report('capture')) },
          { label: t('menu.capturer-la-page-entiere'), accelerator: acc('captureFull'), ...onTab, click: () => void captureActivePage(browser, true).catch(report('full-page capture')) },
          { label: t('menu.capturer-en-mode-portrait'), accelerator: acc('capturePortrait'), ...onTab, click: () => void captureActivePagePortrait(browser).catch(report('portrait capture')) }
        ]
      },
      // ⌥⌘M: the shortcut of this entry, heard while Lucium is in front. With « ⌥⌘M depuis toute
      // application » on, PageAnnotate holds it system-wide instead: the entry only shows it, so that one press never starts the annotation twice.
      ...(actions.annotatePage
        ? [{ label: t('menu.annoter-cette-page'), accelerator: PAGE_TOGGLE_SHORTCUT, registerAccelerator: !state().settings.annotateGlobalShortcut, type: 'checkbox' as const, checked: actions.annotatingPage?.() === true, click: actions.annotatePage }]
        : []),
      // The annotated window share (docs/design/annotation-partage-fenetre.md): listed only when it is built, that is unless LUCIUM_ANNOTATE=0 (sources or smoke run only).
      ...(actions.shareWindow ? [{ label: t('menu.partager-une-fenetre-annotee'), click: actions.shareWindow }] : []),
      { type: 'separator' },
      {
        label: t('menu.enregistrer-sous'),
        submenu: [
          { label: t('menu.enregistrer-la-page-sous'), accelerator: acc('savePage'), ...onTab, click: actions.savePage },
          { label: t('menu.enregistrer-la-page-en-markdown'), accelerator: acc('saveMarkdown'), enabled: page !== null, click: () => void browser.saveMarkdownPage().catch(report('Markdown save')) },
          // Optional: only with the setting "Enregistrer en PDF avec l’adresse" on (among the settings of the downloads).
          ...(state().settings.pdfWithSource
            ? ([{ label: t('menu.enregistrer-en-pdf-avec-l-adresse'), accelerator: acc('savePdfSource'), enabled: tabNow !== undefined && /^https?:\/\//i.test(tabNow.url), click: () => void browser.savePdfWithSource().catch(report('PDF with source')) }] satisfies MenuItemConstructorOptions[])
            : [])
        ]
      },
      { label: t('menu.exporter-la-page-en-markdown'), accelerator: acc('exportMarkdown'), enabled: page !== null, click: () => void browser.exportMarkdown().catch(report('Markdown export')) },
      { label: t('menu.imprimer'), accelerator: acc('print'), ...onTab, click: () => browser.printPage() },
      { type: 'separator' },
      // Translating, the QR code, Picture in Picture, the calls and watching the page (web-tools-menu.ts): each is optional and hidden while its setting is off.
      ...webToolsFileItems(toolsMenu),
      // The summary exists in the menu only once the model is ready (Ollama switched on, at an accepted address).
      {
        label: t('menu.resumer'),
        visible: summaryOn,
        submenu: [
          { label: t('menu.resumer-court'), ...onSummary, click: () => browser.openSummaryTab('short') },
          { label: t('menu.resumer-la-page'), ...onSummary, click: () => browser.openSummaryTab('normal') },
          { label: t('menu.resumer-detaille'), ...onSummary, click: () => browser.openSummaryTab('long') }
        ]
      },
      { type: 'separator' },
      // Read later: the page is kept in the list and its tab closes; a private window keeps no list.
      { label: t('menu.lire-plus-tard'), accelerator: acc('readLater'), enabled: options.private !== true && tabNow !== undefined && isReadLaterUrl(tabNow.url), click: withTab((tab) => browser.dispatch({ type: 'readlater/add', tabId: tab.id })) },
      // Optional: the tab reminders (setting `tabReminders`). Visible only while the function is on and not in a private window.
      { label: t('reminder.me-le-rappeler'), visible: remindersOn, enabled: remindersOn && tabNow !== undefined && isReadLaterUrl(tabNow.url), submenu: tabNow ? reminderPresetItems(browser, store, tabNow.id) : [] },
      { label: t('menu.ajouter-aux-signets'), accelerator: acc('bookmarkAdd'), visible: bookmarksOn, enabled: bookmarksOn && tabNow !== undefined && isBookmarkUrl(tabNow.url), click: withTab((tab) => browser.dispatch({ type: 'bookmark/add', tabId: tab.id })) },
      {
        label: favorite ? t('sidebar.retirer-des-favoris') : t('sidebar.ajouter-aux-favoris'),
        enabled: options.private !== true && tabNow !== undefined && tabNow.private !== true && isBookmarkUrl(tabNow.url),
        click: withTab((tab) => {
          const found = favoritesOfSpace(state(), tab.spaceId).find((f) => f.url === tab.url)
          browser.dispatch(found ? { type: 'favorite/remove', id: found.id } : { type: 'favorite/add', url: tab.url, title: tab.title, faviconUrl: tab.faviconUrl, spaceId: tab.spaceId })
        })
      },
      { label: t('menu.ouvrir-comme-application'), accelerator: acc('openAsApp'), visible: webAppsOn, enabled: webAppsOn && tabNow !== undefined && isBookmarkUrl(tabNow.url), click: () => browser.openAsApp() }
    ]
  }
}

/** Historique (formerly « Archive »): back and forward, then what has been seen, kept and downloaded, and what clears it. */
export function historyMenu({ browser, actions, options, state, acc, kept, facts, withSecondKey }: MenuBarKit): MenuItemConstructorOptions {
  const remindersOn = options.private !== true && state().settings.tabReminders
  return {
    label: t('menu.historique'),
    submenu: [
      ...withSecondKey('back', { label: t('menu.page-precedente'), accelerator: acc('back'), enabled: facts.canGoBack, click: () => browser.nav('back') }),
      ...withSecondKey('forward', { label: t('menu.page-suivante'), accelerator: acc('forward'), enabled: facts.canGoForward, click: () => browser.nav('forward') }),
      { type: 'separator' },
      { label: t('menu.afficher-l-historique'), accelerator: acc('history'), ...kept, click: () => browser.openOverlay({ panel: 'history' }) },
      { label: t('menu.afficher-l-archive'), accelerator: acc('archive'), ...kept, click: () => browser.openOverlay({ panel: 'archive' }) },
      { label: t('menu.afficher-les-telechargements'), accelerator: acc('downloads'), click: () => browser.openOverlay({ panel: 'downloads' }) },
      { label: t('menu.bibliotheque-de-fichiers'), ...kept, click: () => browser.openOverlay({ panel: 'filelibrary' }) },
      { label: t('menu.liste-de-lecture'), accelerator: acc('readLaterList'), ...kept, click: () => browser.openOverlay({ panel: 'readlater' }) },
      // Optional: the tab reminders (setting `tabReminders`). Visible only while the function is on and not in a private window.
      { label: t('reminder.rappels-en-attente'), visible: remindersOn, enabled: remindersOn, submenu: pendingReminderItems(browser, state()) },
      { type: 'separator' },
      { label: t('menu.vider-l-archive'), accelerator: acc('clearArchive'), enabled: options.private !== true && state().archive.length > 0, click: actions.clearArchive },
      { label: t('menu.effacer-l-historique-de-navigation'), accelerator: acc('clearHistory'), ...kept, click: actions.clearHistory },
      // Greyed out in a private window, which keeps no history: the person names the file in the save dialog (history-export.ts).
      { label: t('menu.exporter-l-historique'), ...kept, click: actions.exportHistory }
    ]
  }
}

/** Outils: the notes, the bookmarks and the passwords, what is known of the site on screen and how to clear it, and the tools of the window. */
export function utilitiesMenu({ browser, actions, options, state, acc, kept, onTab, tabNow, report, withSecondKey, toggleOverlay, toolsMenu }: MenuBarKit): MenuItemConstructorOptions {
  const passwordsOn = options.private !== true && state().settings.passwordManager
  const bookmarksOn = options.private !== true && state().settings.bookmarkManager
  // Optional: the quick notes. Their entry is hidden (and its key dead) while the function is off, and in a private window, which keeps none.
  const notesOn = options.private !== true && state().settings.notes
  return {
    label: t('menu.outils'),
    submenu: [
      // The key opens the panel, and closes it when it is the one on screen.
      { label: t('menu.notes'), accelerator: acc('notes'), visible: notesOn, enabled: notesOn, click: toggleOverlay({ panel: 'notes' }) },
      // The panel on a new note tied to the page on screen, the cursor in it. Asked again while the panel is open, it opens again on a new note (a
      // note being written there is not kept, as with ⇧⌘E closing it).
      { label: t('menu.nouvelle-note'), accelerator: acc('newNote'), visible: notesOn, enabled: notesOn, click: () => browser.openOverlay(NEW_NOTE_REQUEST) },
      { label: t('menu.signets'), accelerator: acc('bookmarkList'), visible: bookmarksOn, enabled: bookmarksOn, click: () => browser.openOverlay({ panel: 'bookmarks' }) },
      // Optional: the password manager. Both entries exist for their shortcuts, and are visible (and live) only while it is on and not in a private window.
      { label: t('menu.mots-de-passe'), accelerator: acc('passwords'), visible: passwordsOn, enabled: passwordsOn, click: () => browser.openOverlay({ panel: 'passwords' }) },
      { label: t('menu.remplir-l-identifiant-et-le-mot-de-passe'), accelerator: acc('fillPassword'), visible: passwordsOn, enabled: passwordsOn && tabNow !== undefined, click: () => void getPasswordService()?.fillActive(browser.passwordWindow()).catch(report('password fill')) },
      { type: 'separator' },
      { label: t('menu.infos-et-reglages-du-site'), accelerator: acc('siteInfo'), ...onTab, click: () => browser.openOverlay({ panel: 'site' }) },
      {
        label: t('menu.retoucher-ce-site'),
        accelerator: acc('boost'),
        enabled: options.private !== true && tabNow !== undefined,
        click: () => {
          const host = hostnameOf(activeTab(state())?.url ?? '')
          if (!host) return
          // A site that already has Tweaks lists them (in the site panel); otherwise start a new one.
          const has = state().boosts.some((b) => host === b.host || host.endsWith(`.${b.host}`))
          browser.openOverlay(has ? { panel: 'site' } : { panel: 'boost', host })
        }
      },
      // Optional: the cookies of the profile by site, the sites to keep, and the clean-up that spares them.
      { label: t('menu.cookies-par-site'), accelerator: acc('cookieManager'), visible: options.private !== true && state().settings.cookieManager, click: () => browser.openOverlay({ panel: 'cookies' }) },
      { type: 'separator' },
      ...withSecondKey('clearSiteData', { label: t('menu.effacer-les-donnees-du-site'), accelerator: acc('clearSiteData'), ...onTab, click: () => browser.openOverlay({ panel: 'sitedata' }) }),
      { label: t('menu.effacer-les-donnees-du-site-maintenant'), accelerator: acc('clearSiteDataNow'), ...onTab, click: () => void browser.quickClearSite().catch(report('clear site data')) },
      { label: t('menu.tout-effacer'), accelerator: acc('clearEverything'), ...kept, click: actions.clearEverything },
      { label: t('menu.nouvelle-identite'), accelerator: acc('newIdentity'), ...kept, click: actions.newIdentity },
      { type: 'separator' },
      ...webToolsJsonItems(toolsMenu),
      { label: t('menu.gestionnaire-de-taches'), accelerator: acc('taskManager'), registerAccelerator: false, click: actions.openTaskManager }
    ]
  }
}
