import { afterEach, describe, expect, it, vi } from 'vitest'
import { maskMediaMetadata } from './private-media'

class Metadata {
  title: string
  artist: string
  constructor(init: { title?: string; artist?: string } = {}) {
    this.title = init.title ?? ''
    this.artist = init.artist ?? ''
  }
  get [Symbol.toStringTag]() {
    return 'MediaMetadata'
  }
}

/** A MediaSession whose `metadata` accessor writes to what the engine would hand to the system. */
function page(before: Metadata | null = null) {
  const engine = { metadata: before }
  class Session {
    get metadata() {
      return engine.metadata
    }
    set metadata(value: Metadata | null) {
      engine.metadata = value
    }
  }
  const session = new Session()
  vi.stubGlobal('MediaSession', Session)
  vi.stubGlobal('MediaMetadata', Metadata)
  vi.stubGlobal('navigator', { mediaSession: session })
  return { engine, session }
}

afterEach(() => vi.unstubAllGlobals())

describe('what a private window hands to the media controls', () => {
  it('gives a title and an artist before the page says anything, so nothing falls back on the tab or the address', () => {
    const { engine, session } = page()
    maskMediaMetadata('Lucium')
    expect(engine.metadata).toMatchObject({ title: 'Lucium', artist: 'Lucium' })
    expect(session.metadata).toBeNull()
  })

  it('keeps what the page sets, and what it changes afterwards, from the engine', () => {
    const { engine, session } = page()
    maskMediaMetadata('Lucium')
    const own = new Metadata({ title: 'Secret video', artist: 'Secret channel' })
    session.metadata = own
    own.title = 'Another secret'
    expect(engine.metadata).toMatchObject({ title: 'Lucium', artist: 'Lucium' })
    expect(session.metadata).toBe(own)
    session.metadata = null
    expect(engine.metadata).toMatchObject({ title: 'Lucium' })
    expect(session.metadata).toBeNull()
  })

  it('takes back what the page had already set when the mask comes late (a frame)', () => {
    const own = new Metadata({ title: 'Secret video' })
    const { engine, session } = page(own)
    maskMediaMetadata('Lucium')
    expect(engine.metadata).toMatchObject({ title: 'Lucium' })
    expect(session.metadata).toBe(own)
  })

  it('refuses what the engine would refuse', () => {
    const { engine, session } = page()
    maskMediaMetadata('Lucium')
    expect(() => (session.metadata = { title: 'x' } as unknown as Metadata)).toThrow(TypeError)
    expect(engine.metadata).toMatchObject({ title: 'Lucium' })
  })

  it('masks a document once: a second pass keeps what the page reads', () => {
    const { session } = page()
    maskMediaMetadata('Lucium')
    const own = new Metadata({ title: 'Secret video' })
    session.metadata = own
    const accessor = () => Object.getOwnPropertyDescriptor(Object.getPrototypeOf(session) as object, 'metadata')?.set
    const first = accessor()
    maskMediaMetadata('Lucium')
    expect(session.metadata).toBe(own)
    // Not wrapped again: a frame is swept at every start of a media, and each pass would add a layer.
    expect(accessor()).toBe(first)
  })

  it('does nothing in a document without MediaSession', () => {
    vi.stubGlobal('MediaSession', undefined)
    vi.stubGlobal('navigator', {})
    expect(() => maskMediaMetadata('Lucium')).not.toThrow()
  })
})
