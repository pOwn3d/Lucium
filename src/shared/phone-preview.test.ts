import { describe, expect, it } from 'vitest'
import { phoneBounds, phoneNoteZoom, phoneRoomWidth, parsePhonePreview, phoneSize } from './phone-preview'

const PANE = { x: 240, y: 50, width: 1000, height: 900 }

describe('the room of a page in the mobile preview', () => {
  it('is a phone of 390 × 844 in the middle of the pane', () => {
    expect(phoneBounds(PANE, 1)).toEqual({ x: 545, y: 78, width: 390, height: 844 })
  })

  // A page zoomed in reads fewer CSS pixels in the same room: without the factor, 390 points at 125 % are a 312 px phone.
  it('grows with the zoom of the page, so that the page still reads 390 CSS pixels', () => {
    expect(phoneBounds(PANE, 1.25)).toEqual({ x: 496, y: 50, width: 488, height: 900 })
    expect(phoneBounds(PANE, 0.5)).toEqual({ x: 642, y: 289, width: 195, height: 422 })
  })

  it('is cut to a pane smaller than a phone, never out of it', () => {
    expect(phoneBounds({ x: 10, y: 20, width: 300, height: 400 }, 1)).toEqual({ x: 10, y: 20, width: 300, height: 400 })
  })
})

describe('the width the note beside the phone leaves free', () => {
  it('is the width of the phone, in the pixels of the interface', () => {
    expect(phoneRoomWidth(1, 1)).toBe(390)
    expect(phoneRoomWidth(1.5, 1)).toBe(585)
    expect(phoneRoomWidth(2, 1)).toBe(780)
    // An interface zoomed to 150 % counts in larger pixels: the same phone is fewer of them.
    expect(phoneRoomWidth(1, 1.5)).toBe(260)
    expect(phoneRoomWidth(1.5, 1.5)).toBe(390)
  })
})

describe('when the note beside the phone is drawn', () => {
  const tab = { loading: false, audible: false, muted: false, awake: true, phonePreview: { zoom: 1.5 } }

  it('is for a tab in preview, with the zoom of its page', () => {
    expect(phoneNoteZoom(tab, false)).toBe(1.5)
  })

  it('is not for a tab outside the preview, one whose page is elsewhere, or a locked space', () => {
    expect(phoneNoteZoom(undefined, false)).toBeUndefined()
    expect(phoneNoteZoom({ ...tab, phonePreview: undefined } as never, false)).toBeUndefined()
    expect(phoneNoteZoom({ ...tab, floating: true }, false)).toBeUndefined()
    expect(phoneNoteZoom({ ...tab, callOut: { onTop: true } }, false)).toBeUndefined()
    expect(phoneNoteZoom(tab, true)).toBeUndefined()
  })
})

describe('the choice of the bar, read from a message', () => {
  it('keeps a phone of the list and the side, and nothing else', () => {
    expect(parsePhonePreview({ device: 'pixel-8', landscape: true, more: 1 })).toEqual({ device: 'pixel-8', landscape: true })
    for (const bad of [null, {}, { device: 'nokia', landscape: false }, { device: 'pixel-8' }, { device: 'pixel-8', landscape: 'yes' }]) expect(parsePhonePreview(bad), JSON.stringify(bad)).toBeNull()
  })

  it('gives the size of the phone, on its side when turned', () => {
    expect(phoneSize({ device: 'iphone-15' })).toEqual({ width: 393, height: 852 })
    expect(phoneSize({ device: 'iphone-15', landscape: true })).toEqual({ width: 852, height: 393 })
    expect(phoneSize(undefined)).toEqual({ width: 390, height: 844 })
  })
})
