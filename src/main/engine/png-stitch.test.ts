// The strips of a full-page capture become one PNG: checked on the file written (header, rows once inflated), over a stand-in for nativeImage.
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { pngRows, stitchPngs, type DecodedStrip } from './png-stitch'

/** A fake PNG "file" is `w,h,fill`: the stand-in decodes it to a bitmap of that size, BGRA, every pixel (fill, 0, 255 - fill, 255). */
const decode = (buffer: Buffer): DecodedStrip => {
  const [w, h, fill] = buffer.toString().split(',').map(Number) as [number, number, number]
  return w > 0 ? { width: w, height: h, bgra: Buffer.from(Array.from({ length: w * h }, () => [fill, 0, 255 - fill, 255]).flat()) } : null
}

const strip = (w: number, h: number, fill: number): Buffer => Buffer.from(`${w},${h},${fill}`)

function read(png: Buffer): { width: number; height: number; rows: Buffer } {
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  expect(png.subarray(12, 16).toString()).toBe('IHDR')
  const idat = png.indexOf('IDAT')
  const length = png.readUInt32BE(idat - 4)
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), rows: inflateSync(png.subarray(idat + 4, idat + 4 + length)) }
}

describe('joining the strips of a capture', () => {
  it('writes one picture as tall as all the strips, in their order, with every row led by the filter byte 0', async () => {
    const { width, height, rows } = read(await stitchPngs([strip(2, 3, 10), strip(2, 1, 20), strip(2, 2, 30)], decode))
    expect([width, height]).toEqual([2, 6])
    const stride = 2 * 4 + 1
    expect(rows.length).toBe(stride * 6)
    // BGRA (10, 0, 245, 255) is written RGBA: (245, 0, 10, 255).
    expect([...rows.subarray(0, 5)]).toEqual([0, 245, 0, 10, 255])
    expect(rows[stride * 3 + 1]).toBe(235)
    expect(rows[stride * 4 + 1]).toBe(225)
    expect([...Array(6).keys()].every((y) => rows[y * stride] === 0)).toBe(true)
  })

  it('refuses a strip of another width: the picture would shear', async () => {
    await expect(stitchPngs([strip(2, 1, 0), strip(3, 1, 0)], decode)).rejects.toThrow(/3 px wide, not 2/)
  })

  it('refuses a strip that is not an image', async () => {
    await expect(stitchPngs([strip(2, 1, 0), strip(0, 0, 0)], decode)).rejects.toThrow(/not an image/)
  })

  it('turns BGRA into RGBA row by row', () => {
    expect([...pngRows(Buffer.from([1, 2, 3, 4]), 1, 1)]).toEqual([0, 3, 2, 1, 4])
  })
})
