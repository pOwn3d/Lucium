// Reads the "mozLz4" container Gecko-based browsers put their session files in: the 8 bytes "mozLz40\0", the size of the content
// (32 bits, little endian), then one LZ4 block. Written from the public description of both formats (the LZ4 block format of the lz4
// project; the header as Firefox documents it in xpcom/ioutils/IOUtils.h): no dependency, and no code taken from either.
// The file comes from another program, so every length is checked before it is used.

import { t } from '@shared/i18n'
import { ImportReadError } from './read-error'

const MAGIC = Buffer.from('mozLz40\0', 'latin1')
const HEADER_SIZE = MAGIC.length + 4

/** A damaged block: `readFailureMessage` says "truncated or damaged" for a SyntaxError, the sentence this needs. */
const damaged = (): SyntaxError => new SyntaxError('damaged mozLz4 file')

/** The content of a mozLz4 file, refused when it says it holds more than `maxBytes` (nothing is allocated for it then). */
export function readMozLz4(data: Buffer, maxBytes: number): Buffer {
  // Another magic number is another version of the container (or an encrypted file): say so rather than "damaged".
  if (data.length < HEADER_SIZE || !data.subarray(0, MAGIC.length).equals(MAGIC)) throw new ImportReadError(t('import.format-de-session-inconnu'))
  const size = data.readUInt32LE(MAGIC.length)
  if (size > maxBytes) throw new ImportReadError(t('import.fichier-trop-volumineux', { size: Math.round(size / 1024 / 1024), max: maxBytes / 1024 / 1024 }))

  const out = Buffer.alloc(size)
  let ip = HEADER_SIZE
  let op = 0
  /** A length of 15 in the token goes on in the next bytes, as long as they are 255. */
  const lengthFrom = (nibble: number): number => {
    let length = nibble
    if (nibble !== 15) return length
    let byte: number
    do {
      if (ip >= data.length) throw damaged()
      byte = data[ip++]!
      length += byte
    } while (byte === 255)
    return length
  }

  while (ip < data.length) {
    const token = data[ip++]!
    const literals = lengthFrom(token >> 4)
    // Literals that run past either end are cut by `copy`, and refused by the checks below.
    data.copy(out, op, ip, ip + literals)
    ip += literals
    op += literals
    // The last sequence of a block has literals only.
    if (ip === data.length) break
    if (ip + 2 > data.length) throw damaged()
    const offset = data.readUInt16LE(ip)
    ip += 2
    if (offset === 0 || offset > op) throw damaged()
    const match = lengthFrom(token & 15) + 4
    if (op + match > size) throw damaged()
    // Byte by byte: a match may overlap what it is writing.
    for (const end = op + match; op < end; op++) out[op] = out[op - offset]!
  }
  if (op !== size) throw damaged()
  return out
}
