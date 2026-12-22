import { FILE_OFFER, PRELOAD_WORLD } from '@shared/file-offer'
// Puts files of the disk into the file field a page asked a file for. Electron has no way to add to the system's chooser, so the field is
// clicked again with the DevTools protocol told to intercept the chooser, for that one click: the protocol names the field and takes the path,
// and the page gets the file and its name, never the path. The interception is never left on: while it is, `showOpenFilePicker()` of the page
// is refused (AbortError). Electron-free: the page hands in its debugger, so the rules are tested with a stand-in.

import type { OwnSession, ProtocolDebugger } from './own-session'

export interface FileChooserDeps {
  debugger: ProtocolDebugger
  session: OwnSession
  /** Clicks the field the preload holds, with the user's gesture; false when this document holds none. */
  reopen(): Promise<boolean>
  warn(what: string, error: unknown): void
}

const USER = 'file-chooser'
/** A chooser that did not open within this never will: the interception must not stay on. */
export const CHOOSER_WAIT_MS = 2000

const busy = new WeakSet<OwnSession>()

/** True when the files are in the field. False when they could not be: another debugger holds the page, the field is gone, one is under way. */
export async function giveFilesToField(deps: FileChooserDeps, paths: string[]): Promise<boolean> {
  const { debugger: dbg, session } = deps
  if (busy.has(session) || !session.acquire(USER)) return false
  busy.add(session)
  let opened: (node: number | null) => void = () => {}
  const chooser = new Promise<number | null>((resolve) => (opened = resolve))
  let mainFrame: unknown
  const onMessage = (_event: unknown, method: string, params: unknown, sessionId: string): void => {
    if (method !== 'Page.fileChooserOpened' || sessionId) return
    const { backendNodeId: node, frameId } = (params ?? {}) as { backendNodeId?: unknown; frameId?: unknown }
    // The chooser of the held field is the main frame's: one a frame opens in the same moment gets nothing.
    if (frameId !== mainFrame) return
    opened(typeof node === 'number' ? node : null)
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    dbg.on('message', onMessage)
    await dbg.sendCommand('Page.enable')
    mainFrame = ((await dbg.sendCommand('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }).frameTree.frame.id
    await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: true })
    const node = await Promise.race([
      deps.reopen().then((clicked) => (clicked ? chooser : null)),
      new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), CHOOSER_WAIT_MS)))
    ])
    if (node === null) return false
    await dbg.sendCommand('DOM.setFileInputFiles', { files: paths, backendNodeId: node })
    return true
  } finally {
    clearTimeout(timer)
    dbg.removeListener('message', onMessage)
    // By hand too: a session shared with the colour scheme or the frame guard outlives our leave.
    if (dbg.isAttached()) await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: false }).catch((error: unknown) => deps.warn('cannot give the page its own file chooser back', error))
    session.release(USER)
    busy.delete(session)
  }
}

/**
 * Opens the system's chooser of the field the preload of this contents holds. It takes the contents and not a page: a popup window has the
 * preload of its session, so its click is held too, and it is no page of ours. False when its document holds none.
 */
export async function reopenHeldField(wc: { executeJavaScriptInIsolatedWorld(worldId: number, scripts: Array<{ code: string }>, userGesture?: boolean): Promise<unknown> }): Promise<boolean> {
  return (await wc.executeJavaScriptInIsolatedWorld(PRELOAD_WORLD, [{ code: `globalThis.${FILE_OFFER.reopen}?.() === true` }], true)) === true
}
