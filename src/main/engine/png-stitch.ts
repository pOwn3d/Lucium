// Joins the strips of a full-page capture into one PNG without holding the whole picture: one strip is decoded at a time, its rows go through
// a streaming deflate, and only the compressed bytes pile up. Electron's nativeImage cannot draw one image under another, so the file is written here;
// the decoding is given by the caller (nativeImage), which keeps this file out of Electron.
import { createDeflate, crc32 } from 'node:zlib'

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'latin1')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/** The raw rows of one strip, each led by the filter byte 0, in RGBA order (the bitmap of an image is BGRA). */
export function pngRows(bgra: Buffer, width: number, height: number): Buffer {
  const stride = width * 4
  const rows = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const from = y * stride
    const to = y * (stride + 1) + 1
    for (let x = 0; x < stride; x += 4) {
      rows[to + x] = bgra[from + x + 2]!
      rows[to + x + 1] = bgra[from + x + 1]!
      rows[to + x + 2] = bgra[from + x]!
      rows[to + x + 3] = bgra[from + x + 3]!
    }
  }
  return rows
}

/** A decoded strip: its size and its pixels as BGRA, or null when the bytes are not an image. */
export type DecodedStrip = { width: number; height: number; bgra: Buffer } | null

/** The PNG files of the strips, top to bottom, as one PNG. Rejects when a strip is not an image or is not as wide as the first. */
export async function stitchPngs(strips: Buffer[], decode: (png: Buffer) => DecodedStrip): Promise<Buffer> {
  const deflate = createDeflate({ level: 3 })
  const pieces: Buffer[] = []
  deflate.on('data', (piece: Buffer) => pieces.push(piece))
  const failed = new Promise<never>((_, reject) => deflate.once('error', reject))
  const write = (data: Buffer): Promise<void> => new Promise((done, reject) => deflate.write(data, (error) => (error ? reject(error) : done())))
  let width = 0
  let height = 0
  const run = async (): Promise<void> => {
    for (const [index, png] of strips.entries()) {
      const image = decode(png)
      if (!image || image.width < 1 || image.height < 1) throw new Error(`strip ${index} of the capture is not an image`)
      if (index === 0) width = image.width
      else if (image.width !== width) throw new Error(`strip ${index} of the capture is ${image.width} px wide, not ${width}`)
      await write(pngRows(image.bgra, image.width, image.height))
      height += image.height
    }
    // `end`, not `finish`: the last compressed bytes come out after the stream has taken its last write.
    const ended = new Promise<void>((done) => deflate.once('end', done))
    deflate.end()
    await ended
  }
  await Promise.race([run(), failed])
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', Buffer.concat(pieces)), chunk('IEND', Buffer.alloc(0))])
}
