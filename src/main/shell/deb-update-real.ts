// The adviser of a .deb or .rpm update made of the real parts (a package is told, never installed: app-update.ts, `offerDebUpdate`): Electron's network (`net.fetch`, no cookie, no
// credential), the temporary and the Downloads folders of the application, the system clipboard. The rules are in update-deb-file.ts and update-installer-file.ts.

import { app, net } from 'electron'
import type { PackageFormat } from '@shared/linux-install'
import { ownRequestHeaders } from '@shared/own-requests'
import { installerFolder, type InstallerFetch } from '../update-installer-file'
import { downloadDeb } from '../update-deb-file'
import { systemCopy, type DebAdviser } from './app-update'

const fetchDeb: InstallerFetch = (url, init) => net.fetch(url, init)

export function createDebAdviser(format: PackageFormat, globalPrivacyControl: () => boolean): DebAdviser {
  return {
    format,
    arch: process.arch,
    downloads: () => app.getPath('downloads'),
    // Global Privacy Control goes with the download as with every request the application makes for itself (shared/own-requests.ts).
    // The data folder, not the temporary one: on Linux every account writes to /tmp and could take the name first.
    download: (offer) => downloadDeb({ fetch: fetchDeb, headers: ownRequestHeaders({}, globalPrivacyControl()), workFolder: installerFolder(app.getPath('userData')), downloads: app.getPath('downloads'), arch: process.arch, format }, offer),
    copy: systemCopy
  }
}
