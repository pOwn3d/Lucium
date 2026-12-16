// The call of a page (planche A03): read from what its media bridge reports, and what the band of the mini window may ask of it.

import { describe, expect, it } from 'vitest'
import { CALL_BAND_HEIGHT, CALL_CONTROLS_HEIGHT, callPageBounds, parseCallCommand, parseCallSession } from './call-window'

describe('the call of a page', () => {
  it('is one only while a microphone or a camera track runs', () => {
    expect(parseCallSession(['togglemicrophone', 'hangup'])).toBeNull()
    expect(parseCallSession(['live'])).toEqual({ commands: [] })
    for (const bad of [null, 'live', ['live', 4], ['live', 'x'.repeat(41)], Array(41).fill('live')]) expect(parseCallSession(bad)).toBeNull()
  })

  it('offers the gestures the site registered, with what it says is cut', () => {
    expect(parseCallSession(['live', 'hangup', 'togglemicrophone', 'mic:off', 'camera:off'])).toEqual({ commands: [{ kind: 'mic', on: true }, { kind: 'hangup' }] })
  })

  it('takes a gesture from the band only by its name', () => {
    expect(parseCallCommand({ kind: 'control', control: 'mic', more: 1 })).toEqual({ kind: 'control', control: 'mic' })
    for (const control of ['share', 'toString', '__proto__', undefined, 1]) expect(parseCallCommand({ kind: 'control', control })).toBeNull()
  })

  it('keeps the room of the commands under the page', () => {
    expect(callPageBounds(480, 360, false, true)).toEqual({ x: 0, y: CALL_BAND_HEIGHT, width: 480, height: 360 - CALL_BAND_HEIGHT - CALL_CONTROLS_HEIGHT })
    expect(callPageBounds(480, 360, false).height).toBe(360 - CALL_BAND_HEIGHT)
  })
})
