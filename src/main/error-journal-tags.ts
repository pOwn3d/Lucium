// The tags the journal of the disk may write (error-journal.ts): the words between brackets that open the error lines of Lucium. A closed list, so that a
// message that starts with brackets cannot choose a word of the journal. error-journal.test.ts fails when the code uses a tag that is not here.
export const JOURNAL_TAGS: readonly string[] = [
  'about', 'ai', 'annotate-share', 'appearance', 'applications', 'archive', 'auto-reload', 'automation', 'background', 'backups', 'battery',
  'blank-tab', 'blocker', 'blocking', 'bookmarks', 'boost', 'cache', 'calc', 'call', 'capture', 'capture-helper', 'certificate', 'certificates',
  'clear', 'clear-all', 'clipboard', 'clock', 'close-guard', 'command bar', 'containers', 'contenteditable', 'cookies', 'dark-sites', 'data-setting',
  'dead-tabs', 'deadline', 'debug', 'default-browser', 'demo', 'devtools', 'dialog', 'differentiate', 'display-media', 'dock-badge', 'document offer',
  'downloads', 'drop', 'dry run', 'energy', 'engine', 'exit', 'export', 'ext-page', 'ext-shim', 'extensions', 'fake-fill', 'favicon', 'features',
  'file-offer', 'find', 'first-launch', 'form-guard', 'fullscreen', 'google-sign-in', 'gpu', 'guard', 'help', 'helpers', 'history', 'hover card', 'hsts-preload', 'icon',
  'icon picker', 'icons', 'import', 'internal-page', 'ipc', 'journal', 'json', 'json-view', 'kept-copies', 'language', 'launch', 'launch-choices',
  'lent-tab', 'library', 'link bubble', 'links', 'little', 'live-folders', 'local-site', 'lock', 'lucium', 'mac-folder', 'mac-sync', 'main',
  'markdown', 'media', 'menu', 'motion', 'native', 'net-rules', 'network', 'notes', 'notice', 'notification', 'ocr', 'offline-copy', 'omnibox',
  'open-with', 'other-browser', 'overlay', 'page', 'page watch', 'page-annotate', 'page-index', 'page-tools', 'page-watch', 'passkeys', 'passwords',
  'pdf', 'pdf-ocr', 'peek', 'persist', 'persistence', 'pip', 'preload', 'prelude', 'print', 'privacy', 'private', 'private-media', 'profile',
  'profile-copy', 'profiles', 'proxy', 'publish', 'qr', 'quit', 'read-aloud', 'readable', 'reader', 'reload-all', 'reload-space', 'report',
  'resources', 'restore', 'retired-files', 'safe-browsing', 'scroll bars', 'scroll-memory', 'search', 'session', 'sessions', 'settings', 'share',
  'share-picker', 'shell', 'shortcuts', 'side panel', 'sidebar', 'sidebar background', 'site', 'site panel', 'site-data', 'sleep', 'smoke', 'space',
  'space icon', 'space image', 'space media', 'space-transfer', 'spaces', 'split-drag', 'spotlight', 'startup', 'state', 'status', 'store', 'styles',
  'suggest', 'surface', 'sync', 'tab card', 'tab-capture', 'tab-cycle', 'tab-groups', 'tab-history', 'tabindex', 'tabs', 'task manager', 'taskbar', 'temp-dir',
  'theme', 'thumbnails', 'toolbar', 'tooltip', 'translate', 'tts', 'ui', 'unload', 'unsent', 'update', 'userscripts', 'video', 'video-space', 'web panel',
  'web-app', 'web-hardware', 'webstore', 'widevine', 'window', 'window-share', 'windows', 'x', 'zoom', 'workers'
]
