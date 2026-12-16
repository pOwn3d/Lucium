// Loaded into the main frame of the web pages of the sessions held in memory (private and guest windows), and only in a build that serves passkeys
// with Touch ID (src/main/shell/passkeys.ts). Electron keeps one secret per session to read the keys Touch ID holds: the one of a private session
// is gone when the application quits, so a passkey created there would leave an account with a key nobody can use. A security key or a phone keeps
// its own, and stays offered. Frames inside the page are not reached (Electron loads a session preload into the main frame only), nor the Google
// sign-in pages, where no script goes: both are refused by a header of their answer (src/shared/passkeys.ts).

import { contextBridge } from 'electron'
import { canReachMainWorld } from './main-world'

/** Self-contained on purpose: Electron serializes this function and runs it in the main world, before the scripts of the page. */
function mainWorldPrivatePasskeys(): void {
  const g = globalThis as {
    CredentialsContainer?: { prototype: { create(options?: unknown): Promise<unknown> } }
    PublicKeyCredential?: { isUserVerifyingPlatformAuthenticatorAvailable(): Promise<boolean> }
  }
  const credentials = g.CredentialsContainer?.prototype
  if (!credentials) return
  const create = credentials.create
  credentials.create = function (this: unknown, options?: unknown) {
    const asked = options as { publicKey?: { authenticatorSelection?: object } } | undefined
    if (!asked?.publicKey) return create.call(this, options)
    const publicKey = { ...asked.publicKey, authenticatorSelection: { ...asked.publicKey.authenticatorSelection, authenticatorAttachment: 'cross-platform' } }
    return create.call(this, { ...asked, publicKey })
  }
  if (g.PublicKeyCredential) g.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = () => Promise.resolve(false)
}

if (canReachMainWorld()) {
  try {
    contextBridge.executeInMainWorld({ func: mainWorldPrivatePasskeys })
  } catch (error) {
    console.warn('[lucium] passkeys of this private window could not be kept off this Mac:', error instanceof Error ? error.message : String(error))
  }
}
