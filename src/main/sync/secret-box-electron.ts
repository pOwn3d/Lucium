// The sealing of the device key by `safeStorage` (docs/synchronisation.md §3.3). The only file of src/main/sync/ that imports Electron.
//
// `safeStorage` seals a string: the bytes travel as base64. On macOS the first use may make the system ask the person to let Lucium use its own keychain item
// ("Lucium Safe Storage"): it happens when the synchronisation is switched on for the first time (docs/synchronisation.md §17, to verify on a build). At launch the
// keychain is asked only by the folder shared by the Macs, and only while its switch is on: the marks follow the state under this Mac's identifier (mac-folder.ts).

import { safeStorage } from 'electron'
import type { SecretBox } from './secret-box'

export function electronSecretBox(): SecretBox {
  return {
    // On Linux without a keyring the engine may still say yes and seal with a key written in its own code (`basic_text`): that is not sealing.
    available: () => safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'),
    seal: (plain) => safeStorage.encryptString(plain.toString('base64')),
    open: (sealed) => Buffer.from(safeStorage.decryptString(sealed), 'base64')
  }
}
