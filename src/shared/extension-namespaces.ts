// Apart from extension-access.ts, which reaches the texts of the interface: a preload reads this one.

/** The top-level `chrome.*` namespaces the library defines for everyone and the extension platform only for an extension that declared the permission. */
export const NAMESPACE_PERMISSION: Readonly<Record<string, string>> = {
  cookies: 'cookies',
  webNavigation: 'webNavigation',
  contextMenus: 'contextMenus',
  notifications: 'notifications',
  topSites: 'topSites',
  privacy: 'privacy',
  webRequest: 'webRequest',
  downloads: 'downloads'
}
