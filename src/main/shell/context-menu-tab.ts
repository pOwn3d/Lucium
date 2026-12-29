// The context menu of a tab of the sidebar (context-menus.ts, kind `tab`), and the menu of a multiple selection of tabs it gives way to when the
// click landed in one.

import type { BrowserWindow, MenuItemConstructorOptions } from 'electron'
import { reminderPresetItems } from './reminder-menu'
import type { MenuTarget } from '@shared/ipc'
import { isPlusAnchor } from '@shared/plus-menu'
import { tabName, type SidebarState, type TabItem } from '@shared/model'
import { isReadLaterUrl } from '@shared/read-later'
import { isBookmarkUrl } from '@shared/bookmarks'
import { groupLabels, groupSummary, markdownLinks } from '@shared/selection'
import { activeTab, sidebarOrder, splitFor } from '@shared/sidebar'
import { spaceGlyph } from '@shared/space-icon'
import { favoritesOfSpace } from '@shared/favorite-scope'
import { tabStep } from '@shared/tab-step'
import { menuCloseAction } from '@shared/tab-close'
import { NEW_WINDOW } from '@shared/window-move'
import { branchOf, childrenOf } from '@shared/tab-tree'
import { clearHostOfUrl, isClearedOnClose } from '@shared/site-clear'
import { isSiteExcluded } from '@shared/sleep'
import { isUnreadOff } from '@shared/unread-sites'
import { siteMuteRuleOf } from '@shared/muted-sites'
import { autoplayHostOf } from '@shared/autoplay'
import { hostnameOf } from '@shared/url'
import { t, tp } from '@shared/i18n'
import { workViewSaveRefusal } from '@shared/work-views'
import { otherBrowserAddress } from '@shared/other-browser'
import type { StateStore } from '../store'
import { openInOtherBrowser } from './other-browser'
import { currentPlatform } from '../platform'
import type { Browser } from './browser'
import { autoReloadMenuItem } from './auto-reload-menu'
import { containerMenuItems } from './container-menu'
import { renameOnRow, block, entry, firstLevel, forCard, keepSubmenu, moveTabsToSpace, shareItem, template, withMore, writeClipboard, type Block, type Item, type MenuContext } from './context-menu-kit'
import { dispositionItem, saveAsWorkView } from './context-menu-split'
import { stopLabel } from '@shared/tab-capture'
import { hasShareMenu } from './share-menu'

/** « Arrêter la capture du son » for a tab an extension captures the sound of; nothing for any other. */
export function captureMenuItems(capturedBy: string | undefined, stop: () => void): Item[] {
  return capturedBy === undefined ? [] : [entry('mute', { label: stopLabel(), click: stop })]
}

/** « Mettre l'appel en fenêtre flottante » for a tab in a call, « Afficher en fenêtre flottante » for any other web page, the entry back for the one out. */
export function callMenuItems(browser: Browser, tabId: string): Item[] {
  const offer = browser.callEntry(tabId)
  if (offer === 'move') return [firstLevel(entry('mini', { label: t('call-window.mettre'), click: () => void browser.openCall(tabId) }))]
  if (offer === 'move-page') return [firstLevel(entry('mini', { label: t('call-window.mettre-page'), click: () => void browser.openCall(tabId) }))]
  if (offer !== 'back' && offer !== 'back-page') return []
  return [firstLevel(entry('mini', { label: offer === 'back' ? t('call-window.ramener') : t('call-window.ramener-page'), click: () => browser.floatingVideoTab(tabId, 'back') }))]
}

/** The entries of "Déplacer vers la fenêtre": one per other normal window (what it shows under its name), then a new window. */
function windowMoveItems(browser: Browser, tabId: string): Item[] {
  const send = (id: string) => () => void browser.sendTabToWindow(tabId, id)
  const windows = browser.windowMoveChoices().map((choice): Item => ({ label: choice.label, ...(choice.title !== undefined ? { sublabel: choice.title } : {}), click: send(choice.id) }))
  return [...windows, ...(windows.length > 0 ? ([{ type: 'separator' }] satisfies Item[]) : []), { label: t('menu.nouvelle-fenetre'), click: send(NEW_WINDOW) }]
}

/** The tabs a menu on `target` applies to when it was opened inside a multiple selection (two or more tabs of one space), in sidebar order. */
function selectedTabs(state: SidebarState, tab: TabItem, selection: unknown): TabItem[] {
  if (!Array.isArray(selection)) return []
  const wanted = new Set(selection.filter((id): id is string => typeof id === 'string'))
  if (!wanted.has(tab.id)) return []
  const tabs = sidebarOrder(state, tab.spaceId).filter((t) => wanted.has(t.id))
  return tabs.length >= 2 ? tabs : []
}

/** The menu of a multiple selection: what can be done to the tabs together (archive, new folder with them, copy their links). */
function selectionMenuItems(tabs: TabItem[], browser: Browser, store: StateStore, win: BrowserWindow, context: MenuContext): MenuItemConstructorOptions[] {
  const state = store.get()
  const ids = tabs.map((t) => t.id)
  const summary = groupSummary(tabs)
  const labels = groupLabels(summary)
  const otherSpaces = state.spaces.filter((s) => s.id !== tabs[0]!.spaceId)
  return template(
    [
      block(t('ctx.bloc-organiser'), [
        entry('folder', { label: labels.newFolder, click: () => browser.dispatch({ type: 'folder/create-with', tabIds: ids }) }),
        entry('copy', { label: labels.copyLinks, click: () => writeClipboard(browser, markdownLinks(tabs, state.settings.stripCopiedLinks), () => browser.showToast(tp('ctx.liens-markdown-copies', tabs.length), undefined, undefined, { done: true })) }),
        // A session keeps the selection only (File › Sessions…); a private window keeps no session.
        ...(browser.isPrivate() ? [] : [entry('save', { label: t('ctx.enregistrer-comme-session'), click: () => browser.openOverlay({ panel: 'sessions', focus: 'save', tabIds: ids }) })]),
        entry('pin', {
          label: labels.pin,
          // Each tab goes through its own action. A pinned tab goes to the end of the pinned list and an unpinned one to the top
          // of Today, so the tabs are pinned from the first and unpinned from the last to keep the order of the sidebar.
          click: () => {
            for (const tab of summary.allPinned ? [...tabs].reverse() : tabs) if (tab.pinned === summary.allPinned) browser.dispatch({ type: summary.allPinned ? 'tab/unpin' : 'tab/pin', id: tab.id })
          }
        }),
        ...(otherSpaces.length > 0
          ? [
              entry('move', {
                label: t('ctx.deplacer-vers-l-espace'),
                submenu: otherSpaces.map((s) => ({ label: `${spaceGlyph(s)} ${s.name}`, click: () => moveTabsToSpace(browser, store, win, ids, s.id) }))
              })
            ]
          : [])
      ]),
      block(
        t('ctx.bloc-archiver-et-fermer'),
        [
          entry('archive', {
            label: labels.archive,
            enabled: summary.archivable > 0,
            click: () => {
              // The notice with "Annuler" is the browser's own (it follows every action that archives several tabs).
              browser.dispatch({ type: 'tabs/archive-many', ids })
            }
          }),
          // A Today tab is closed, a pinned one put to sleep: the same action does either.
          entry('close', { label: labels.close, click: () => tabs.forEach((tab) => browser.closeByUser(menuCloseAction(tab))) })
        ],
        true
      )
    ],
    context
  )
}

export function tabMenuItems(target: Extract<MenuTarget, { kind: 'tab' }>, browser: Browser, store: StateStore, win: BrowserWindow, context: MenuContext): MenuItemConstructorOptions[] {
  const state = store.get()
  const act = (action: Parameters<Browser['dispatch']>[0]) => () => browser.dispatch(action)
  const tab = state.tabs.find((t) => t.id === target.id)
  if (!tab) return []
  const grouped = selectedTabs(state, tab, target.selection)
  if (grouped.length > 0) return selectionMenuItems(grouped, browser, store, win, context)
  // Favourites are kept per profile: whether this page is one is a question about the profile of its space.
  const isFavorite = favoritesOfSpace(state, tab.spaceId).find((f) => f.url === tab.url)
  const info = browser.snapshot().runtime.tabs[tab.id]
  const muted = info?.muted ?? false
  const awake = browser.livePageIds().includes(tab.id)
  const otherSpaces = state.spaces.filter((s) => s.id !== tab.spaceId)
  const split = splitFor(state, tab.id)
  const splitCandidates = state.tabs.filter((t) => t.spaceId === tab.spaceId && t.id !== tab.id && !splitFor(state, t.id))
  const canJoinSplit = split ? split.tabIds.length < 4 : true
  const todayTabs = state.tabs.filter((t) => t.spaceId === tab.spaceId && !t.pinned)
  // One place up or down among the tabs of its group, as a drop would move it: the keyboard reaches the reordering through this menu.
  const upStep = tabStep(state, tab.id, -1)
  const downStep = tabStep(state, tab.id, 1)
  const position = todayTabs.findIndex((t) => t.id === tab.id)
  const hasTabsAbove = position > 0
  const hasTabsBelow = position !== -1 && position < todayTabs.length - 1
  // The row the person right-clicked: the sheets this menu opens hang from it. A malformed one is dropped, and the sheet is centred.
  const anchor = isPlusAnchor(target.anchor) ? { anchor: target.anchor } : {}
  const edit = (focus: 'name' | 'icon') => () => browser.openOverlay({ panel: 'tab', tabId: tab.id, focus, ...anchor })
  const archive = (scope: 'above' | 'below' | 'others') => act({ type: 'tab/archive-group', id: tab.id, scope })
  const sleepState = browser.sleepStateOf(tab.id)
  const shown = browser.isShown(tab.id)
  const siteExcluded = isSiteExcluded(tab.url, state.settings.sleepExcludedHosts)
  // Listed while the function is off is not erased: the entry then reads as unchecked, and a click switches the function on.
  const erasedAtClose = state.settings.siteDataClearOnCloseEnabled && isClearedOnClose(state.settings.siteDataClearOnClose, tab.url)
  // The shortcuts shown at the right of an entry are the user's own (Réglages › Raccourcis). A shortcut acts on the tab on screen, so it is shown only on
  // the entries of that tab: on another tab's menu it would promise something else than what the entry does.
  const unreadOff = isUnreadOff(state.settings.siteUnreadOff, tab.url)
  const siteMuted = siteMuteRuleOf(state.settings.siteMuted, tab.url) !== null
  const onScreen = activeTab(state)?.id === tab.id
  const key = (id: string): Pick<Item, 'accelerator' | 'registerAccelerator'> => {
    const accelerator = onScreen ? currentPlatform().accelerator(id, state.settings.keyBindings) : undefined
    return accelerator ? { accelerator, registerAccelerator: false } : {}
  }
  // A page on screen cannot be put to sleep. A pinned tab already has its own "Mettre en veille" (it is also its close).
  const sleepItems: Item[] = [
    ...(tab.pinned
      ? [forCard('sleep', entry('sleep', { label: t('ctx.mettre-en-veille'), ...key('closeTab'), click: () => browser.closeByUser({ type: 'tab/close', id: tab.id }) }))]
      : [forCard('sleep', entry('sleep', { label: t('ctx.mettre-en-veille'), enabled: sleepState !== 'asleep' && !shown, click: () => void browser.sleepNow(tab.id) }))]),
    // A frozen tab is thawed where it is (not shown, not reloaded), as the button on its row does.
    sleepState === 'frozen'
      ? entry('freeze', { label: t('ctx.degeler-l-onglet'), click: () => void browser.thawTab(tab.id) })
      : entry('freeze', { label: t('ctx.geler-garde-la-page-en-memoire'), enabled: sleepState === 'awake' && !shown, click: () => void browser.sleepNow(tab.id, 'freeze') }),
    // The marks and the list of sites are the shared state's: a private window follows the main window's settings and keeps none of its own.
    ...(browser.isPrivate()
      ? []
      : ([
          { type: 'separator' },
          { label: t('ctx.ne-jamais-mettre-cet-onglet-en-veille'), type: 'checkbox', checked: tab.keepAwake === true, click: act({ type: 'tab/keep-awake', id: tab.id, keep: tab.keepAwake !== true }) },
          // The list keeps one tab of each site awake unless every tab is kept (Réglages, `sleepExcludedKeepAll`): the entry says which.
          { label: state.settings.sleepExcludedKeepAll ? t('ctx.garder-tous-les-onglets-de-ce-site-eveilles') : t('ctx.garder-un-onglet-de-ce-site-eveille'), type: 'checkbox', checked: siteExcluded, enabled: hostnameOf(tab.url) !== '', click: act({ type: 'sleep/exclude-site', site: tab.url, excluded: !siteExcluded }) }
        ] satisfies Item[]))
  ]
  // Optional: the entries of the tab tree, only with the function on and for a Today tab that has a branch to fold or a parent to leave.
  const children = state.settings.tabTree && !tab.pinned ? childrenOf(state.tabs, tab.id) : []
  const treeItems: Item[] = [
    ...(children.length > 0 ? [entry('branch', { label: tab.treeCollapsed ? t('ctx.deplier-les-onglets-enfants') : t('ctx.replier-les-onglets-enfants'), click: act({ type: 'tab/tree-collapse', id: tab.id }) })] : []),
    ...(state.settings.tabTree && tab.parentId !== undefined ? [entry('branch', { label: t('menu.sortir-l-onglet-de-son-parent'), click: act({ type: 'tab/tree-detach', id: tab.id }) })] : [])
  ]
  const archiveBranch: Item[] =
    children.length > 0
      ? [
          entry('archive', {
            label: t('ctx.archiver-l-onglet-et-ses-onglets-enfants'),
            click: () => {
              const ids = branchOf(store.get().tabs, tab.id).map((t) => t.id)
              // A private window only knows the single-tab action (it has no archive to keep).
              if (browser.isPrivate()) ids.forEach((id) => browser.closeByUser({ type: 'tab/archive', id }))
              else browser.dispatch({ type: 'tabs/archive-many', ids })
            }
          })
        ]
      : []
  // "Archive Other Tabs" and "Archive Tabs Above" only exist when there is something to archive; "Below" is always there, greyed out when nothing is below.
  const hasOthers = state.tabs.some((t) => t.spaceId === tab.spaceId && !t.pinned && t.id !== tab.id)
  // The address a pinned tab has left: the way back to it, its replacement by the page on screen and the cut from the pinned tab only exist then (MENUS.md § 1.2).
  const leftAnchor = tab.pinned && !!tab.anchorUrl && tab.anchorUrl !== tab.url
  // Hidden, not greyed, where it does not apply (MENUS.md, rule 3): « Couper le son » is there while the page plays or is cut.
  const soundEntry =
    awake && (muted || info?.audible === true) ? [forCard('mute', entry('mute', { label: muted ? t('ctx.reactiver-le-son') : t('ctx.couper-le-son'), ...key('muteTab'), click: () => browser.toggleMute(tab.id) }))] : []
  // « Arrêter la capture du son » stands next to the sound of the tab: it is the same question (what is making the sound).
  const captured = captureMenuItems(info?.capturedBy, () => browser.stopTabCapture(tab.id))
  const splitAdd = forCard('split', entry('split', {
    label: t('toolbar.ajouter-une-vue-scindee'),
    enabled: canJoinSplit,
    ...key('addSplit'),
    click: () => {
      browser.dispatch({ type: 'tab/select', id: tab.id })
      browser.openOverlay({ panel: 'commandbar', mode: 'split', initial: '' })
    }
  }))
  const splitWith =
    canJoinSplit && splitCandidates.length > 0
      ? [
          entry('split', {
            label: split ? t('ctx.ajouter-un-onglet-a-la-vue-scindee') : t('ctx.vue-scindee-avec'),
            submenu: splitCandidates.slice(0, 20).map((t) => ({
              label: tabName(t).slice(0, 60) || t.url,
              click: act({ type: 'split/create', tabId: tab.id, withTabId: t.id })
            }))
          })
        ]
      : []
  const duplicate = forCard('duplicate', entry('dup', { label: t('ctx.dupliquer'), ...key('duplicateTab'), click: act({ type: 'tab/duplicate', id: tab.id }) }))
  const closeOthers = entry('close', { label: t('ctx.fermer-les-autres-onglets-du-jour'), click: act({ type: 'tab/close-others', id: tab.id }) }, true)
  // « How to see this page » (board L01): the floating window comes after the split view, before « Dupliquer ».
  const floating = callMenuItems(browser, tab.id)
  // The tab of a split view opens with the split view's own entries (MENUS.md § 1.3); the others are in « Plus » when the twelve are exceeded.
  const open: Item[] = split
    ? [
        ...splitWith,
        entry('split', { label: t('ctx.retirer-de-la-vue-scindee'), click: act({ type: 'split/remove', tabId: tab.id }) }),
        dispositionItem(split, browser),
        // « Enregistrer comme vue de travail… », where a person looks for it: on a tab of the split view (it is also in the menu of the split view's options button).
        ...(state.settings.workViewsEnabled && !browser.isPrivate() ? [saveAsWorkView(workViewSaveRefusal(state, split), () => browser.openOverlay({ panel: 'workview', splitId: split.id }))] : []),
        splitAdd,
        ...floating,
        duplicate
      ]
    : [splitAdd, ...splitWith, ...floating, duplicate]
  const archiveItems: Item[] = tab.pinned
    ? []
    : [
        entry('archive', { label: t('ctx.archiver-les-onglets-en-dessous'), enabled: hasTabsBelow, click: archive('below') }),
        ...(hasTabsAbove ? [entry('archive', { label: t('ctx.archiver-les-onglets-au-dessus'), click: archive('above') })] : []),
        ...(hasOthers ? [entry('archive', { label: t('ctx.archiver-les-autres-onglets'), click: archive('others') })] : [])
      ]
  // « Archiver › » of « Plus »: below, above, the others, then the tab's own branch (a pinned tab has none of them).
  const archiveSubmenu: Item[] = [...archiveItems, ...archiveBranch]
  // « Ouvrir dans › » of « Plus »: another browser, an application window, the containers; each only where it applies.
  const openInItems: Item[] = [
    ...(browser.isGuest() ? [] : [entry('share', { label: t('menu.ouvrir-dans-un-autre-navigateur'), enabled: otherBrowserAddress(tab.url) !== null, click: () => void openInOtherBrowser(browser, win, tab) })]),
    ...(!browser.isPrivate() && state.settings.webAppWindows ? [entry('app', { label: t('menu.ouvrir-comme-application'), enabled: isBookmarkUrl(tab.url), ...key('openAsApp'), click: () => browser.openAsApp(tab.id) })] : []),
    // Optional: the container entries come only with the function on (nothing at all otherwise).
    ...containerMenuItems(browser, state, tab).map((item) => entry('container', item))
  ]
  // The site's data goes when its last tab closes. A private window has nothing to erase (its session is thrown away whole), and a private tab leaves no site in the settings.
  const eraseAtClose: Item[] =
    browser.isPrivate() || tab.private === true || clearHostOfUrl(tab.url) === null
      ? []
      : ([{ label: t('ctx.effacer-les-donnees-du-site-a-la-fermeture'), type: 'checkbox', checked: erasedAtClose, click: act({ type: 'siteclear/site', site: tab.url, on: !erasedAtClose, tabId: tab.id }) }] satisfies Item[])
  // The blocks of MENUS.md § 1.1 (Ouvrir, Copier et partager, Organiser, Personnaliser, Archiver et fermer), twelve entries at most on the first level; the rest is
  // in « Plus » (setting them so adds or takes away no entry).
  const first: Block[] = [
    block(t('ctx.bloc-ouvrir'), open),
    block(t('ctx.bloc-copier-et-partager'), [
      forCard('copy', entry('copy', {
        label: t('ctx.copier-le-lien'),
        accelerator: currentPlatform().accelerator('copyUrl', state.settings.keyBindings),
        registerAccelerator: false,
        click: () => writeClipboard(browser, browser.copyable(tab.url), () => undefined)
      })),
      ...(hasShareMenu() ? [forCard('share', entry('share', shareItem(tab.url)))] : [])
    ]),
    block(t('ctx.bloc-organiser'), [
      forCard('pin', entry('pin', { label: tab.pinned ? t('ctx.desepingler') : t('ctx.epingler'), ...key('pin'), click: act({ type: tab.pinned ? 'tab/unpin' : 'tab/pin', id: tab.id }) })),
      ...(leftAnchor ? [entry('reload', { label: t('sidebar.revenir-a-l-adresse-epinglee'), click: act({ type: 'tab/back-to-anchor', id: tab.id }) })] : []),
      entry('star', {
        label: isFavorite ? t('sidebar.retirer-des-favoris') : t('sidebar.ajouter-aux-favoris'),
        click: act(isFavorite ? { type: 'favorite/remove', id: isFavorite.id } : { type: 'favorite/add', url: tab.url, title: tab.title, faviconUrl: tab.faviconUrl, spaceId: tab.spaceId })
      }),
      ...(otherSpaces.length > 0
        ? [
            forCard('move', entry('move', {
              label: t('ctx.deplacer-vers-l-espace'),
              submenu: otherSpaces.map((s) => ({
                label: `${spaceGlyph(s)} ${s.name}`,
                click: () => moveTabsToSpace(browser, store, win, [tab.id], s.id)
              }))
            }))
          ]
        : [])
    ]),
    block(t('ctx.bloc-personnaliser'), [...soundEntry, ...captured, entry('rename', { label: t('ctx.renommer'), click: () => renameOnRow(win, `.tab[data-id=${JSON.stringify(tab.id)}]`, edit('name')) })]),
    block(
      t('ctx.bloc-archiver-et-fermer'),
      [
        ...(tab.pinned ? [] : [forCard('archive', firstLevel(entry('archive', { label: t('menu.archiver-l-onglet'), ...key('closeTab'), click: () => browser.closeByUser({ type: 'tab/archive', id: tab.id }) })))]),
        // On the first level of the drawn menu, even when it is cut to twelve (SPEC § 17: to be judged with use).
        // Not red: closing can be undone (⇧⌘T, the archive). `--danger` is for what destroys without return (spec § 20.4).
        forCard('close', firstLevel(entry('close', { label: t('ctx.fermer-l-onglet'), click: () => browser.closeByUser(menuCloseAction(tab)) }))),
        ...(tab.pinned ? [] : [closeOthers])
      ],
      true
    )
  ]
  // « Plus » (MENUS.md § 1.1): sleeping and reloading, the icon and the sound of the site, the containers, windows and application, the tree, the archive and the data of the site.
  const more: Block[] = [
    block('', [
      keepSubmenu(entry('sleep', { label: t('ctx.mettre-en-veille'), submenu: sleepItems })),
      keepSubmenu(entry('reload', autoReloadMenuItem(tab, browser, isPlusAnchor(target.anchor) ? target.anchor : undefined))),
      // Remind me: the tab leaves the column and comes back at the chosen time (setting `tabReminders`); a private window keeps none.
      ...(!browser.isPrivate() && state.settings.tabReminders ? [forCard('remind', keepSubmenu(entry('clock', { label: t('reminder.me-le-rappeler'), enabled: isReadLaterUrl(tab.url), submenu: reminderPresetItems(browser, store, tab.id) })))] : []),
      // Read later: keeps the page in the read-later list and closes the tab (a pinned tab stays). A private window keeps no list.
      ...(browser.isPrivate() ? [] : [forCard('readLater', entry('clock', { label: t('menu.lire-plus-tard'), enabled: isReadLaterUrl(tab.url), ...key('readLater'), click: act({ type: 'readlater/add', tabId: tab.id }) }))]),
      // Optional: only while the function is on (a setting), and never in a private window, which keeps no bookmark and has no application windows.
      ...(!browser.isPrivate() && state.settings.bookmarkManager ? [forCard('bookmark', entry('bookmark', { label: t('menu.ajouter-aux-signets'), enabled: isBookmarkUrl(tab.url), ...key('bookmarkAdd'), click: act({ type: 'bookmark/add', tabId: tab.id }) }))] : [])
    ]),
    block('', [
      entry('icon', { label: t('ctx.changer-l-icone'), click: edit('icon') }),
      // The sound of the site, in every tab, now and later (the site panel has the same switch). No site list is kept for a private tab; a private window has its own.
      ...(tab.private === true || autoplayHostOf(tab.url) === null
        ? []
        : ([{ label: t('ctx.couper-le-son-de-ce-site'), type: 'checkbox', checked: siteMuted, click: act({ type: 'mute/site', site: tab.url, muted: !siteMuted, tabId: tab.id }) }] satisfies Item[])),
      // The unread count of the site, as the site panel offers it (same action): a private tab or window keeps no site list, and a page without a web host has no site.
      ...(browser.isPrivate() || tab.private === true || autoplayHostOf(tab.url) === null
        ? []
        : ([{ label: t('ctx.masquer-le-compteur-de-messages-de-ce-site'), type: 'checkbox', checked: unreadOff, click: act({ type: 'unread/site', site: tab.url, off: !unreadOff, tabId: tab.id }) }] satisfies Item[]))
    ]),
    block('', [
      // « Ouvrir dans › »: another browser, an application window, the containers (MENUS.md § 1.1). Nothing when none of them applies.
      ...(openInItems.length > 0 ? [keepSubmenu(entry('share', { label: t('ctx.ouvrir-dans'), submenu: openInItems }))] : []),
      // Moving to another window (a drag of the row does it too): the other windows, by the names the Window menu gives them, and a new one. A tab of a
      // split view goes with the other panes, as a drag of its row takes them. Never in a private window: its tabs do not leave it.
      ...(browser.isPrivate() ? [] : [keepSubmenu(entry('move', { label: t('ctx.deplacer-vers-la-fenetre'), submenu: windowMoveItems(browser, tab.id) }))])
    ]),
    block('', [
      ...treeItems,
      ...(leftAnchor
        ? [
            entry('pin', { label: t('ctx.remplacer-l-adresse-epinglee-par-la-page'), click: act({ type: 'tab/replace-anchor', id: tab.id }) }),
            entry('pin', { label: t('ctx.separer-de-l-onglet-epingle'), click: act({ type: 'tab/separate', id: tab.id }) })
          ]
        : []),
      // One place up or down among the tabs of its group, as a drop would move it: the keyboard reaches the reordering through this menu.
      entry('up', { label: t('ctx.deplacer-vers-le-haut'), enabled: upStep !== null, ...key('moveTabUp'), click: () => { if (upStep) browser.dispatch({ type: 'tab/move', id: tab.id, ...upStep }) } }),
      entry('down', { label: t('ctx.deplacer-vers-le-bas'), enabled: downStep !== null, ...key('moveTabDown'), click: () => { if (downStep) browser.dispatch({ type: 'tab/move', id: tab.id, ...downStep }) } })
    ]),
    block('', [...(archiveSubmenu.length > 0 ? [keepSubmenu(entry('archive', { label: t('ctx.archiver'), submenu: archiveSubmenu }))] : []), ...eraseAtClose])
  ]
  // Over twelve, the entries of the split view that are not in its group, then the sound and « Fermer les autres onglets du jour », go into « Plus » first.
  return template(withMore(first, more, [...(split ? [splitAdd, duplicate] : []), ...(tab.pinned ? [] : [closeOthers]), ...captured, ...soundEntry]), context)
}
