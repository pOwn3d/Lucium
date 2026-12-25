// The one place the WebRTC policy of a page is set. Two features ask for one: the protection against fingerprinting, page by page, and a VPN
// extension that routes a profile, for every page of its session (engine/proxy-pilot.ts). The stricter of the two holds, and the page gets its
// own back when the session is let go.

type Policy = 'default' | 'default_public_interface_only' | 'default_public_and_private_interfaces' | 'disable_non_proxied_udp'

/** The part of a web contents the gate uses (no import of Electron: engine-port.test.ts). */
export interface GatedContents {
  session: object
  isDestroyed(): boolean
  setWebRTCIPHandlingPolicy(policy: Policy): void
}

const STRICTNESS: readonly Policy[] = ['default', 'default_public_and_private_interfaces', 'default_public_interface_only', 'disable_non_proxied_udp']

/** Neither side ever loosens what the other asked: an extension that routes nothing could otherwise undo the protection of a page. */
const stricter = (a: Policy | undefined, b: Policy | undefined): Policy | undefined => (a === undefined ? b : b === undefined || STRICTNESS.indexOf(a) >= STRICTNESS.indexOf(b) ? a : b)

export class WebRtcGate {
  private readonly wanted = new WeakMap<object, Policy>()
  private readonly forced = new WeakMap<object, Policy>()
  private readonly routed = new WeakSet<object>()
  private readonly touched = new WeakSet<object>()

  /** What a page asks for itself (`null`: Chromium's own). */
  want(contents: GatedContents, policy: Policy | null): void {
    if (policy === null) this.wanted.delete(contents)
    else this.wanted.set(contents, policy)
    this.apply(contents)
  }

  /** Holds every page of a session to a policy, those that exist (`all`) and those to come (`born`), or lets them be again. */
  force(session: object, policy: Policy | null, all: Iterable<GatedContents>): void {
    if ((this.forced.get(session) ?? null) === policy) return
    if (policy === null) this.forced.delete(session)
    else this.forced.set(session, policy)
    for (const contents of all) if (!contents.isDestroyed() && contents.session === session) this.apply(contents)
  }

  /**
   * Holds every page of a session whose traffic was given a route (a proxy of the settings, or the cut-off that follows a refused one): WebRTC
   * would otherwise send its UDP outside of it. Kept apart from `force`, so that letting go of an extension's route does not undo it.
   */
  route(session: object, held: boolean, all: Iterable<GatedContents>): void {
    if (this.routed.has(session) === held) return
    if (held) this.routed.add(session)
    else this.routed.delete(session)
    for (const contents of all) if (!contents.isDestroyed() && contents.session === session) this.apply(contents)
  }

  born(contents: GatedContents): void {
    if (this.forced.has(contents.session) || this.routed.has(contents.session)) this.apply(contents)
  }

  private apply(contents: GatedContents): void {
    if (contents.isDestroyed()) return
    const held = this.routed.has(contents.session) ? 'disable_non_proxied_udp' : undefined
    const policy = stricter(held, stricter(this.forced.get(contents.session), this.wanted.get(contents)))
    // A page nothing was ever asked of is never touched.
    if (policy === undefined && !this.touched.has(contents)) return
    this.touched.add(contents)
    try {
      contents.setWebRTCIPHandlingPolicy(policy ?? 'default')
    } catch (error) {
      console.warn('[guard] cannot set the WebRTC policy of a page:', error instanceof Error ? error.message : error)
    }
  }
}

export const webRtcGate = new WebRtcGate()
