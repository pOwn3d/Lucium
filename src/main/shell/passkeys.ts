// Passkeys with Touch ID (docs/cles-d-acces.md). Electron serves them once it is told the keychain access group the application is signed with; the
// group is in a build only when that build holds the right to it (scripts/package-drm.mjs, MAIN_VITE_WEBAUTHN_GROUP). Without one, nothing here
// does anything: no call, no listener, no preload.

import type { App, BaseWindow, MessageBoxOptions, Session, WebFrameMain } from 'electron'
import { join } from 'node:path'
import { SIGN_IN_PRELOAD_EXCLUDES } from '@shared/google-sign-in'
import { t } from '@shared/i18n'

export interface PasskeyDeps {
  /** The keychain access group built into the application, empty in a build without the right to one. */
  group: string
  app: Pick<App, 'on' | 'configureWebAuthn'>
  /** The window that shows the frame, or null when it is gone. */
  windowOf(frame: WebFrameMain): BaseWindow | null
  showMessageBox(window: BaseWindow, options: MessageBoxOptions): Promise<{ response: number }>
  log(message: string, detail?: unknown): void
}

export interface Passkeys {
  /** Whether this build serves passkeys with Touch ID: the engine then keeps them out of the sessions held in memory. */
  served: boolean
  /** After `ready`, and again when the language of the interface may have changed (the sentence of the Touch ID prompt is part of the setting). */
  configure(): void
}

interface Account {
  credentialId: string
  name?: string
  displayName?: string
}

const LABEL_MAX = 60

/** A name a site gave, as it may be written: one line, no control or direction character. */
function oneLine(text: string | undefined): string {
  return (text ?? '').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim()
}

/** The same, short enough for a button. */
const clean = (text: string | undefined): string => oneLine(text).slice(0, LABEL_MAX)

export function accountLabel(account: Account, index: number): string {
  const names = [...new Set([clean(account.displayName), clean(account.name)].filter(Boolean))]
  return names.join(' — ') || t('passkeys.compte-sans-nom', { number: index + 1 })
}

export const privatePasskeysPath = (): string => join(__dirname, '../preload/private-passkeys.js').replace('app.asar', 'app.asar.unpacked')

/** Call before the application is ready: every session made from then on (the default one, a profile's, a container's, a private window's) is followed. */
export function installPasskeys(deps: PasskeyDeps): Passkeys {
  const group = deps.group.trim()
  if (!group) return { served: false, configure: () => {} }
  // One list at a time: pages cannot stack boxes.
  let asking = false

  const choose = async (details: { relyingPartyId: string; accounts: Account[]; frame: WebFrameMain | null }): Promise<string | undefined> => {
    const { accounts, frame } = details
    if (accounts.length <= 1) return accounts[0]?.credentialId
    if (asking || !frame) return undefined
    const window = deps.windowOf(frame)
    if (!window) return undefined
    asking = true
    try {
      const buttons = [...accounts.map(accountLabel), t('passkeys.annuler')]
      const { response } = await deps.showMessageBox(window, { type: 'question', message: t('passkeys.quel-compte', { site: oneLine(details.relyingPartyId) }), buttons, defaultId: 0, cancelId: accounts.length, noLink: true })
      return accounts[response]?.credentialId
    } finally {
      asking = false
    }
  }

  deps.app.on('session-created', (ses: Session) => {
    // Without a listener Electron refuses every sign-in with a passkey, even with a single account. The answer is given exactly once.
    ses.on('select-webauthn-account', (event, details, callback) => {
      event.preventDefault()
      void choose(details).then(callback, (error: unknown) => {
        deps.log('[passkeys] the account could not be chosen, the sign-in is cancelled:', error)
        callback()
      })
    })
    if (!ses.isPersistent()) ses.registerPreloadScript({ id: 'lucium-private-passkeys', type: 'frame', filePath: privatePasskeysPath(), excludeMatches: [...SIGN_IN_PRELOAD_EXCLUDES] })
  })

  let reason: string | null = null
  return {
    served: true,
    configure() {
      const promptReason = t('passkeys.motif-touch-id')
      if (promptReason === reason) return
      try {
        deps.app.configureWebAuthn({ touchID: { keychainAccessGroup: group, promptReason } })
        reason = promptReason
      } catch (error) {
        // The application starts all the same: sites are then told this Mac has no authenticator, as in a build without the right.
        deps.log('[passkeys] Touch ID could not be configured:', error)
      }
    }
  }
}
