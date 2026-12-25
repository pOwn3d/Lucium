// Keeps what a private (or guest) window plays out of the media controls of the system (src/shared/private-media.ts): the preload covers the
// main frame of each page before its scripts, the frames inside it are masked from here as their documents come, and again when media starts.
// A frame whose video starts before its document is ready may show the title of the tab and the address of the site for that moment.

import { join } from 'node:path'
import { isGoogleSignInUrl, SIGN_IN_PRELOAD_EXCLUDES } from '@shared/google-sign-in'
import { maskMediaMetadata, PRIVATE_MEDIA_LABEL } from '@shared/private-media'

export const privateMediaPath = (): string => join(__dirname, '../preload/private-media.js').replace('app.asar', 'app.asar.unpacked')

// What this needs of Electron, told by shape: the port keeps the import of Electron to the engine's own files (engine-port.test.ts).
interface Frame {
  url: string
  detached: boolean
  isDestroyed(): boolean
  executeJavaScript(script: string): Promise<unknown>
  on(event: 'dom-ready', listener: () => void): unknown
}

interface Contents {
  session: object
  mainFrame: { framesInSubtree: Frame[] }
  on(event: 'frame-created', listener: (event: unknown, details: { frame?: Frame | null }) => void): unknown
  on(event: 'did-frame-finish-load' | 'media-started-playing', listener: () => void): unknown
}

interface Held {
  registerPreloadScript(script: { id: string; type: 'frame'; filePath: string; excludeMatches: string[] }): unknown
}

interface Application {
  on(event: 'web-contents-created', listener: (event: unknown, contents: Contents) => void): unknown
}

export class PrivateMedia {
  private readonly sessions = new WeakSet<object>()
  private watching = false

  constructor(private readonly app: () => Application) {}

  /** For a session held in memory, before its first page. */
  install(ses: Held): void {
    ses.registerPreloadScript({ id: 'lucium-private-media', type: 'frame', filePath: privateMediaPath(), excludeMatches: [...SIGN_IN_PRELOAD_EXCLUDES] })
    this.sessions.add(ses)
    if (this.watching) return
    this.watching = true
    this.app().on('web-contents-created', (_event, wc) => {
      if (this.sessions.has(wc.session)) watch(wc)
    })
  }
}

function watch(wc: Contents): void {
  const script = `(${maskMediaMetadata.toString()})(${JSON.stringify(PRIVATE_MEDIA_LABEL)})`
  const mask = (frame: Frame): void => {
    // No script goes into Google's sign-in pages.
    if (frame.isDestroyed() || frame.detached || isGoogleSignInUrl(frame.url)) return
    frame.executeJavaScript(script).catch((error: unknown) => console.warn('[private-media] a frame could not be masked:', error instanceof Error ? error.message : String(error)))
  }
  const sweep = (): void => {
    for (const frame of wc.mainFrame.framesInSubtree) mask(frame)
  }
  wc.on('frame-created', (_event, details) => {
    const frame = details.frame
    frame?.on('dom-ready', () => mask(frame))
  })
  wc.on('did-frame-finish-load', sweep)
  wc.on('media-started-playing', sweep)
}
