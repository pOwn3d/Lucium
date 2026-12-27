// What the media controls of the system show for a private (or guest) window: the name of the browser, never what is playing.
//
// Chromium feeds "Now Playing" (macOS), the media overlay of Windows and MPRIS (Linux) from the MediaSession of the page, and falls back to the
// title of the tab and the address of the site. Chrome hides all that for a private window through `content::MediaSessionClient`, which
// Electron does not implement (Chromium 156, Electron 45.5.0). A MediaSession whose title and artist are never empty leaves nothing to fall back on.

/** Title and artist handed to the system: a product name, so it needs no translation and tells a page nothing about the person. */
export const PRIVATE_MEDIA_LABEL = 'Lucium'

/**
 * Sets the neutral metadata on the MediaSession of this document and keeps what the page sets from reaching the engine (the page still reads it back).
 * Self-contained on purpose, with no named inner function: it is serialized into the main world (preload) and into frames (`toString`).
 */
export function maskMediaMetadata(label: string): void {
  const g = globalThis as unknown as {
    MediaSession?: { prototype: object }
    MediaMetadata?: new (init: { title: string; artist: string }) => unknown
    navigator: { mediaSession?: object }
  }
  const prototype = g.MediaSession?.prototype
  const Metadata = g.MediaMetadata
  const session = g.navigator.mediaSession
  const native = prototype ? Object.getOwnPropertyDescriptor(prototype, 'metadata') : undefined
  const nativeGet = native?.get
  const nativeSet = native?.set
  if (!prototype || !Metadata || !session || !nativeGet || !nativeSet) return
  const mark = Symbol.for('lucium.private-media')
  if (mark in nativeSet) return
  const asked = new WeakMap<object, unknown>()
  asked.set(session, nativeGet.call(session))
  nativeSet.call(session, new Metadata({ title: label, artist: label }))
  Object.defineProperty(prototype, 'metadata', {
    configurable: true,
    enumerable: native.enumerable,
    get(this: object) {
      return asked.get(this) ?? null
    },
    set: Object.assign(
      function (this: object, value: unknown) {
        // As the engine's own setter: anything else than a MediaMetadata or nothing is refused.
        if (value !== null && value !== undefined && Object.prototype.toString.call(value) !== '[object MediaMetadata]') {
          throw new TypeError("Failed to set the 'metadata' property on 'MediaSession': the value is not a MediaMetadata.")
        }
        asked.set(this, value ?? null)
      },
      { [mark]: true }
    )
  })
}
