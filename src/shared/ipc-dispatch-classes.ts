// Every action of the reducer and every key of the settings is in ONE class: what the interface may send through the `dispatch` channel, and what only the
// main process says (ipc-policy.ts). The lists are closed: a type or a key the reducer gains without a decision here is refused to the interface, and
// `ipc-policy.test.ts` lists the members of `Action` and `Settings` and fails for it, so that nothing new is let through by default.

import type { Action } from './sidebar-actions'
import type { Settings } from './model-settings'

/** The actions the interface sends itself: the sidebar, the menus of the interface, the panels and the settings pages. */
export const INTERFACE_ACTION_TYPES = [
  'archive/add', 'archive/clear', 'archive/restore', 'archive/restore-last', 'archive/sweep', 'autoplay/site', 'blocking/exempt-site', 'blocking/site-mode', 'client-certificate/forget', 'cookies/site', 'language/site',
  'bookmark/add', 'bookmark/edit', 'bookmark/open', 'bookmark/remove', 'bookmark/tag-delete', 'bookmark/tag-rename', 'boost/delete', 'boost/save',
  'commandbar/forget', 'commandbar/put-back', 'commandbar/used', 'compact/toggle', 'container/create', 'container/delete', 'container/permission',
  'container/rule', 'container/update', 'copyunblock/site', 'developer/site', 'extension/fold-proxy-mark', 'extension/set-enabled', 'favorite/add',
  'favorite/edit', 'favorite/move', 'favorite/open', 'favorite/place', 'favorite/remove', 'filterlist/enable', 'folder/archive', 'folder/bottom',
  'folder/collapse-all', 'folder/create', 'folder/create-with', 'folder/delete', 'folder/duplicate', 'folder/icon', 'folder/look', 'folder/move', 'folder/no-wake',
  'folder/rename', 'folder/to-space', 'folder/toggle', 'javascript/site', 'livefolder/create', 'livefolder/edit', 'livefolder/read', 'livefolder/refresh', 'mute/site',
  'panel-size/noticed', 'panel-size/set', 'permission/set', 'profile/hand-over', 'profile/used', 'readable/site', 'readlater-folder/collapse', 'readlater-folder/create',
  'readlater-folder/delete', 'readlater-folder/rename', 'readlater/add', 'readlater/clear', 'readlater/mark-all-read', 'readlater/move', 'readlater/open', 'readlater/remove',
  'reminder/add', 'reminder/cancel', 'reminder/fire', 'reminder/open', 'session/delete', 'session/rename', 'session/restore', 'session/save',
  'settings/update', 'siteclear/site', 'sleep/exclude-site', 'space/apply-themes', 'space/aside', 'space/background-position', 'space/create', 'space/delete',
  'space/duplicate',
  'space/header', 'space/move', 'space/panel-add', 'space/panel-remove', 'space/reopen', 'space/search', 'space/select', 'space/update', 'style/add', 'style/rename', 'split/create', 'split/grid',
  'split/layout', 'split/move', 'split/orientation', 'split/ratios', 'split/remove', 'tab/archive', 'tab/archive-group', 'tab/auto-reload',
  'tab/back-to-anchor', 'tab/back-to-origin', 'tab/close', 'tab/close-others', 'tab/duplicate', 'tab/forget-origin', 'tab/icon', 'tab/keep-awake', 'tab/move',
  'tab/move-to-space', 'tab/open', 'tab/pin', 'tab/remove-pinned', 'tab/rename', 'tab/replace-anchor', 'tab/select', 'tab/separate', 'tab/set-container',
  'tab/tree-collapse', 'tab/tree-detach', 'tab/unpin', 'tab/update', 'tabs/archive-many', 'tabs/keep-dead', 'tabs/move', 'tabs/reset-pinned', 'tabs/tidy', 'tabs/try-dead',
  'today/clear', 'unread/site', 'view/capture', 'view/create', 'view/edit', 'view/move', 'view/open', 'view/remove', 'view/reset', 'view/save'
] as const satisfies readonly Action['type'][]

/**
 * What the person switches on for an extension (shared/profiles.ts `consentsOf`): the interface may take an agreement back (« Arrêter » of the proxy), never
 * give one: that goes through the request of the Extensions page, which the main process checks against an installed extension.
 */
export const AGREEMENT_ACTION_TYPES = ['extension/set-proxy-control', 'extension/set-user-scripts', 'extension/set-tab-capture'] as const satisfies readonly Action['type'][]

/** The settings the interface writes with `settings/update`, as the settings pages, the guide and the menus do. */
export const INTERFACE_SETTING_KEYS = [
  'searchUrlTemplate', 'privateSearchUrlTemplate', 'siteSearches', 'linkRoutes', 'mailtoWebHandler', 'mailtoWebHandlerUrl', 'sidebarVisible', 'sidebarWidth', 'sidePanelWidth', 'interfaceAppearance', 'accentColor', 'savedLook',
  'websiteAppearance', 'peekWithShift', 'littleArcArchiveHours', 'fullUrlInToolbar', 'toolbarLayout', 'showReloadAllButton', 'reloadAllWakes', 'dragWindowFromToolbar', 'showMenuBar', 'windowsMenuBar',
  'suggestionsNoticeSeen', 'welcomeDone', 'firstLaunchDone', 'firstRunStep', 'arcGuideSeen', 'whatsNewSheet', 'profileCopyBeforeUpdate', 'lastSeenVersion',
  'forceHighContrast', 'forceReduceMotion', 'forceReduceTransparency', 'hoverCards', 'tabCard', 'tabCardImage', 'tabCardActions', 'allowScreenShare', 'showTabMemory', 'dockUnreadBadge', 'tabStateBadges',
  'downloadStatusChip', 'favoriteNames', 'resourceGauge', 'pauseVideoOnLoad', 'showToolbar', 'sidebarRight', 'spaceImages', 'webPanels', 'appIcon',
  'warnBeforeQuitting', 'autoUpdate', 'windowsAutoUpdate', 'autoInstallUpdates', 'updateChannel', 'chromeNativeHosts', 'littleArcShortcut', 'boostsEnabled', 'boostScriptImport',
  'boostSharing', 'tidyPinnedTitles', 'tidyFoldersPosition', 'tidyDownloads', 'blockAds', 'blockTrackers', 'blockCookieBanners', 'refuseCookieBanners', 'cookieBannerSites', 'cookieRefusalNoticeSeen', 'blockCosmetic',
  'disabledFilterLists', 'filterUpdateDays', 'blockExceptions', 'popupExceptions', 'blockMode', 'blockModeSites', 'blockScriptlets', 'reduceFingerprint',
  'fingerprintStrict', 'fingerprintGenericLocale', 'fingerprintExceptions', 'roundedWindow', 'roundedWindowFullscreen', 'blockThirdPartyCookies', 'thirdPartyCookieExceptions', 'unwrapRedirects', 'unwrapExceptions', 'safeBrowsing',
  'safeBrowsingExceptions', 'blockPings', 'trimReferer', 'httpsOnly', 'httpsOnlyExceptions', 'typoGuard', 'warnInsecureForm', 'profileNames',
  'allowThemeToSites', 'keyBindings', 'externalLinksInLittleArc', 'searchSuggestions', 'peekOnExternalLinks', 'autoPictureInPicture', 'autoPictureInPictureCalls',
  'sitePictureInPictureInLucium', 'mediaPlayer', 'autoArchiveHours', 'sleepAfterMinutes', 'sleepAwakeMax', 'sleepFreezeAfterMinutes', 'sleepMode',
  'sleepExcludedHosts', 'sleepExcludedKeepAll', 'miniWindowSites', 'sleepSkipAudible', 'sleepSkipPinned', 'sleepNotify', 'loadAllTabsAtLaunch', 'webStoreInstall',
  'webStoreUpdates', 'siteDataTypes', 'siteDataSubdomains', 'siteDataReload', 'siteDataHttp', 'siteDataConfirm', 'siteDataAutoClose', 'siteDataNotify',
  'siteDataAnimation', 'siteDataKeepRecents', 'siteDataRecents', 'developerHosts', 'localSiteStrip', 'restoreWindows', 'usedProfiles', 'historyOff', 'historyKeepDays', 'dohCustom',
  'dohMode', 'dohProvider', 'dohCustomUrl', 'proxyEnabled', 'proxy', 'cookieManager', 'cookieKeepHosts', 'privateTabs', 'tabContainers', 'independentWindows',
  'updateNotices', 'httpsUpgrade', 'softwareNoticeMuted', 'softwareDrawing', 'protectedVideos', 'gpuChoice', 'sendGpc', 'stripTrackingParams', 'stripCopiedLinks', 'resolveFavicons', 'siteZoom',
  'autoplayPolicy', 'spellCheck', 'siteAutoplay', 'siteLanguage', 'siteUnreadOff', 'siteMuted', 'autoplayPerSite', 'siteDataClearOnCloseEnabled', 'siteDataClearOnClose',
  'siteDataClearOnQuit', 'siteDataClearOnQuitAll', 'clearAllKeepHosts', 'siteJavascriptOff', 'siteCopyUnblock', 'customFilterListsEnabled', 'autoBackup',
  'autoBackupKeep', 'autoBackupMinutes', 'reopenHistory', 'interfaceTranslated', 'language', 'translateLocal', 'translateSystemEngine', 'translateTarget',
  'translateAlways', 'translateNeverSites', 'translateSystemNoticeSeen', 'extensionOverflow', 'unpinnedExtensions', 'extensionPlaces', 'extensionDataApis', 'extensionTabCapture',
  'userScripts', 'vimKeys', 'vimKeysExcludedHosts', 'tabGroupFolders', 'omniboxKeywords', 'passwordManager', 'passwordTouchIdOnFill', 'passwordNeverSaveHosts',
  'passwordContactFill', 'saverStillVideo', 'qrCode', 'jsonFormatter', 'jsonViewer', 'autoScroll', 'scrollSync', 'rememberScroll', 'workViewsEnabled', 'focusMode', 'focusSites',
  'focusScheduleOn', 'focusDays', 'focusFrom', 'focusTo', 'focusMinutes', 'focusUntil', 'focusSnoozeUntil', 'mouseGestures', 'mouseGestureExcludedHosts', 'videoPill', 'videoPillHiddenSites',
  'caretBrowsing', 'mouseGestureStep', 'mouseGestureActions', 'pageContentIndex', 'pageIndexExcludedHosts', 'pageIndexOffSpaces', 'pageWatch', 'pageWatches', 'readAloud', 'batterySaver', 'downloadPause',
  'downloadResume', 'downloadAskWhere', 'offerRecentFiles', 'warnExecutableDownload', 'openWithMemory', 'openUnsaved', 'pdfWithSource', 'pdfMargins', 'pdfBackground',
  'useReadLaterFolders', 'readLaterOfflineCopy', 'readableMode', 'siteReadableMode', 'readableToolbarButton', 'windowVibrancy', 'sidebarOpacity',
  'windowBorder', 'cardOutline', 'backClosesOpenedTab', 'tabCycleRecent', 'spaceSwipe', 'fullscreenOwnSpace', 'dragToSplit', 'raiseAllWindows', 'warnBeforeClosingWindow',
  'modifiedClickBackground', 'blankLinkBackground', 'compactMode', 'tabTree', 'showZoomIndicator', 'nameWindows', 'uiScale', 'density', 'shape', 'minimumFontSize', 'pageFont', 'pageFontExceptions', 'panelSizes',
  'showAdvancedSettings', 'suggestHistory', 'suggestTabs', 'suggestArchive', 'suggestReadLater', 'goToOpenTab', 'searchBangs', 'searchDiscovery',
  'searchDiscoverySeen', 'commandBarCalc', 'commandBarSize', 'commandBarShape', 'commandBarWidthPercent', 'tabSearch', 'tabGrid', 'shortcutHelp', 'findRegex', 'littleArcModifier',
  'littleArcNewTabLinks', 'littleDownloadBubble', 'guestProfile', 'webHardware', 'annotateCapture', 'annotateGlobalShortcut', 'shareModeShortcut', 'annotateBar',
  'annotateBarHintSeen', 'sidebarKeyNoticeSeen', 'favoritesHintSeen', 'archiveNoticeSeen', 'discoverTip', 'discoverTipDay', 'discoverPath', 'discoverMarks', 'discoverSeen', 'annotateAutoClear', 'annotateAutoClearSeconds',
  'annotateLetterKeys', 'urlAutomation', 'forgetUnusedPermissionsDays', 'tabReminders', 'bookmarkManager', 'liveFolders', 'webAppWindows',
  'documentPictureInPicture', 'notes', 'notesListButton', 'notesSiteReminder', 'ollamaConfig', 'aiSummary', 'spotlightIndex', 'spotlightHistory'
] as const satisfies readonly (keyof Settings)[]

/**
 * The settings the interface may write only under a check of the main process (`interfaceMayDispatch`): `extensionPaths` only shorter (« Retirer »),
 * `openWithApps` only forgetting an application, `profiles` only with a download folder the user picked in the system's folder box.
 */
export const CHECKED_SETTING_KEYS = ['extensionPaths', 'openWithApps', 'profiles'] as const satisfies readonly (keyof Settings)[]
