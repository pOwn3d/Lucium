// A PNG as far as a capture is checked (its signature and the width of its header), for the tests of the captures of the notes.

export function png(width: number, size = 64): Buffer {
  const out = Buffer.alloc(Math.max(24, size))
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  out.writeUInt32BE(width, 16)
  return out
}
