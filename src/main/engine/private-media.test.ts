// The media controls of the system and the private windows: which sessions are masked, and which frames. The script a frame is given is run for
// real (node:vm) on a stand-in MediaSession, so a mask that could not be serialized would fail here.

import { runInNewContext } from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PrivateMedia, privateMediaPath } from './private-media'

type Listener = (...args: unknown[]) => void

function emitter() {
  const listeners = new Map<string, Listener[]>()
  return {
    on: (name: string, listener: Listener) => void listeners.set(name, [...(listeners.get(name) ?? []), listener]),
    emit: (name: string, ...args: unknown[]) => listeners.get(name)?.forEach((listener) => listener(...args))
  }
}

/** A frame with its own main world: what its MediaSession would hand to the system is in `shown`. */
function frame(url = 'https://video.example/embed') {
  const world = { shown: null as { title: string } | null }
  const context = { world, Symbol, WeakMap, Object, TypeError }
  runInNewContext(
    `class MediaSession { get metadata() { return world.shown } set metadata(value) { world.shown = value } }
     class MediaMetadata { constructor(init) { Object.assign(this, init) } }
     globalThis.MediaSession = MediaSession
     globalThis.MediaMetadata = MediaMetadata
     globalThis.navigator = { mediaSession: new MediaSession() }`,
    context
  )
  const events = emitter()
  return {
    ...events,
    url,
    world,
    detached: false,
    isDestroyed: () => false,
    executeJavaScript: vi.fn(async (script: string) => void runInNewContext(script, context))
  }
}

function setup() {
  const app = emitter()
  const media = new PrivateMedia(() => app as never)
  const preloads: unknown[] = []
  const session = { registerPreloadScript: (script: unknown) => void preloads.push(script) }
  media.install(session)
  const open = (of: object, frames: ReturnType<typeof frame>[]) => {
    const wc = { ...emitter(), session: of, mainFrame: { framesInSubtree: frames } }
    app.emit('web-contents-created', {}, wc)
    return wc
  }
  return { app, media, session, preloads, open }
}

afterEach(() => vi.restoreAllMocks())

describe('private windows and the media controls of the system', () => {
  it('registers the preload of the main frame in the private session', () => {
    expect(setup().preloads).toEqual([{ id: 'lucium-private-media', type: 'frame', filePath: privateMediaPath(), excludeMatches: expect.arrayContaining(['https://accounts.google.com/*']) }])
  })

  it('masks a frame when its document is ready, when a frame finishes loading and when media starts', () => {
    const { session, open } = setup()
    const inner = frame()
    const other = frame()
    const late = frame()
    const wc = open(session, [other])
    wc.emit('frame-created', {}, { frame: inner })
    inner.emit('dom-ready')
    expect(inner.world.shown).toMatchObject({ title: 'Lucium', artist: 'Lucium' })
    expect(other.world.shown).toBeNull()
    wc.emit('did-frame-finish-load')
    expect(other.world.shown).toMatchObject({ title: 'Lucium' })
    wc.mainFrame.framesInSubtree.push(late)
    wc.emit('media-started-playing')
    expect(late.world.shown).toMatchObject({ title: 'Lucium' })
  })

  it('leaves the pages of other sessions alone', () => {
    const { open } = setup()
    const normal = frame()
    const wc = open({}, [normal])
    wc.emit('media-started-playing')
    expect(normal.executeJavaScript).not.toHaveBeenCalled()
  })

  it('puts no script in the Google sign-in pages, nor in a frame that is gone', () => {
    const { session, open } = setup()
    const signIn = frame('https://accounts.google.com/signin')
    const gone = { ...frame(), detached: true }
    open(session, [signIn, gone]).emit('media-started-playing')
    expect(signIn.executeJavaScript).not.toHaveBeenCalled()
    expect(gone.executeJavaScript).not.toHaveBeenCalled()
  })

  it('subscribes once, however many private windows are opened', () => {
    const { media, open } = setup()
    const second = { registerPreloadScript: () => undefined }
    media.install(second)
    const inner = frame()
    open(second, [inner]).emit('media-started-playing')
    expect(inner.executeJavaScript).toHaveBeenCalledTimes(1)
  })

  it('says so when a frame cannot be masked', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { session, open } = setup()
    const broken = frame()
    broken.executeJavaScript.mockRejectedValue(new Error('frame gone'))
    open(session, [broken]).emit('media-started-playing')
    await Promise.resolve()
    await Promise.resolve()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be masked'), 'frame gone')
  })
})
