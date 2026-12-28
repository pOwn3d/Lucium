// The system clipboard as the password service uses it for a password: the text and, in the same atomic write, the marker that tells clipboard
// managers not to keep it (the convention of nspasteboard.org, which 1Password and the others follow). Electron's promise-based
// clipboard writes a raw platform format through the `electron application/osclipboard;format="…"` key; whether macOS then carries the marker is
// the one thing only a real run can show (docs/gestionnaire-mots-de-passe.md §5).

/** The macOS pasteboard type that marks a copy as a secret. */
export const CONCEALED_TYPE = 'org.nspasteboard.ConcealedType'

/** A raw format of the system clipboard, in the key Electron takes it by. */
const raw = (format: string): string => `electron application/osclipboard;format="${format}"`

/**
 * The entries that tell a clipboard history to leave the copy alone, per system: nspasteboard on macOS; on Windows the three formats read by the
 * Win+V history and the cloud clipboard (the last two are a DWORD, 0 = no); on Linux the hint Klipper (KDE) reads. None of the Windows and Linux
 * ones has been tried on a real machine yet.
 */
export function concealMarkers(platform: NodeJS.Platform): Record<string, string | Blob> {
  if (platform === 'darwin') return { [raw(CONCEALED_TYPE)]: '1' }
  if (platform === 'win32') {
    const no = (): Blob => new Blob([new Uint8Array(4)])
    return { [raw('ExcludeClipboardContentFromMonitorProcessing')]: '1', [raw('CanIncludeInClipboardHistory')]: no(), [raw('CanUploadToCloudClipboard')]: no() }
  }
  return { [raw('x-kde-passwordManagerHint')]: 'secret' }
}

/** The two things of Electron's clipboard that are used here, so that a test can stand in for them. */
export interface ElectronClipboardLike<Item> {
  write(items: Item[]): Promise<void>
}

/** Writes `text` and the concealing markers in one call: all the entries of a `write()` are committed together, so the text is never there unmarked. */
export function concealedWriter<Item>(clipboard: ElectronClipboardLike<Item>, makeItem: (entries: Record<string, string | Blob>) => Item, platform: NodeJS.Platform = process.platform): (text: string) => Promise<void> {
  return (text) => clipboard.write([makeItem({ 'text/plain': text, ...concealMarkers(platform) })])
}
