// The WebRTC policy of a page when two features ask for one: the protection of the page, and the VPN extension of its profile.

import { describe, expect, it } from 'vitest'
import { WebRtcGate, type GatedContents } from './webrtc-gate'

function page(session: object) {
  const seen: string[] = []
  const contents: GatedContents = { session, isDestroyed: () => false, setWebRTCIPHandlingPolicy: (policy) => void seen.push(policy) }
  return { contents, now: () => seen.at(-1) }
}

describe('the WebRTC gate', () => {
  it('never loosens what a page asks for, whatever the session is held to', () => {
    const gate = new WebRtcGate()
    const session = {}
    const p = page(session)
    gate.want(p.contents, 'default_public_interface_only')
    gate.force(session, 'default', [p.contents])
    expect(p.now()).toBe('default_public_interface_only')
    gate.force(session, 'default_public_and_private_interfaces', [p.contents])
    expect(p.now()).toBe('default_public_interface_only')
  })

  it('holds a page to the stricter policy of its session, and gives the page its own back', () => {
    const gate = new WebRtcGate()
    const session = {}
    const p = page(session)
    gate.want(p.contents, 'default_public_interface_only')
    gate.force(session, 'disable_non_proxied_udp', [p.contents])
    expect(p.now()).toBe('disable_non_proxied_udp')
    gate.want(p.contents, 'default')
    expect(p.now()).toBe('disable_non_proxied_udp')
    gate.force(session, null, [p.contents])
    expect(p.now()).toBe('default')
  })
})

describe('a session whose traffic has a route', () => {
  it('holds its pages, those born after too, and letting go of an extension does not undo it', () => {
    const gate = new WebRtcGate()
    const session = {}
    const first = page(session)
    const late = page(session)
    gate.route(session, true, [first.contents])
    gate.born(late.contents)
    gate.force(session, 'disable_non_proxied_udp', [first.contents])
    gate.force(session, null, [first.contents])
    expect([first.now(), late.now()]).toEqual(['disable_non_proxied_udp', 'disable_non_proxied_udp'])
    gate.route(session, false, [first.contents])
    expect(first.now()).toBe('default')
  })
})
