// Linux without a keyring: the engine seals with a key written in its own code (`basic_text`), which the security check says.
// No Electron here: the main process reads the backend once it is ready and records it.

let lacking = false

/** Whether cookies are sealed with a known key. */
export const lacksKeyring = (platform: string, backend: () => string): boolean => platform === 'linux' && backend() === 'basic_text'

export function recordKeyring(platform: string, backend: () => string): void {
  lacking = lacksKeyring(platform, backend)
}

export const keyringOfSnapshot = (): { cookiesWithoutKeyring?: true } => (lacking ? { cookiesWithoutKeyring: true } : {})
