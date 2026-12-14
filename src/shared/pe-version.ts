// The strings a Windows executable says about itself (ProductName, FileDescription…): the VERSIONINFO resource of its PE file. Read only, from
// the bytes: no process, no module. The file belongs to another program, so every offset is checked and nothing that is read is trusted.

/** Reads at most `length` bytes of the file at `offset`: fewer (or none) past its end. */
export type ReadAt = (offset: number, length: number) => Uint8Array

/** Biggest resource section read: icons make it a few megabytes at most in a browser's executable. */
export const MAX_RESOURCE_BYTES = 32 * 1024 * 1024

const MAX_SECTIONS = 96
const MAX_STRINGS = 100
const RT_VERSION = 16

const view = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

/** The bytes of the resource section and the address it is loaded at, or null. Throws a RangeError on a file cut inside its headers. */
function resourceSection(read: ReadAt): { bytes: Uint8Array; address: number; root: number } | null {
  const dos = view(read(0, 64))
  if (dos.getUint16(0, true) !== 0x5a4d) return null // "MZ"
  const peAt = dos.getUint32(0x3c, true)
  const coff = view(read(peAt, 24))
  if (coff.getUint32(0, true) !== 0x4550) return null // "PE\0\0"
  const sections = Math.min(coff.getUint16(6, true), MAX_SECTIONS)
  const optionalSize = coff.getUint16(20, true)
  const optional = view(read(peAt + 24, optionalSize))
  const magic = optional.getUint16(0, true)
  if (magic !== 0x10b && magic !== 0x20b) return null
  const directories = magic === 0x10b ? 96 : 112
  if (optional.getUint32(directories - 4, true) < 3) return null
  const resources = optional.getUint32(directories + 16, true)
  if (resources === 0) return null
  const table = view(read(peAt + 24 + optionalSize, sections * 40))
  for (let row = 0; row < sections * 40; row += 40) {
    const address = table.getUint32(row + 12, true)
    const size = table.getUint32(row + 16, true)
    if (resources < address || resources >= address + size) continue
    if (size > MAX_RESOURCE_BYTES) return null
    return { bytes: read(table.getUint32(row + 20, true), size), address, root: resources - address }
  }
  return null
}

/** The version resource: type 16, then its first name and its first language. */
function versionResource(read: ReadAt): Uint8Array | null {
  const section = resourceSection(read)
  if (!section) return null
  const data = view(section.bytes)
  let at = section.root
  // Three levels of directories (type, name, language); an entry with the high bit points at the next one.
  for (let level = 0; level < 3; level++) {
    const entries = data.getUint16(at + 12, true) + data.getUint16(at + 14, true)
    let target: number | null = null
    for (let i = 0; i < entries && target === null; i++) {
      const entry = at + 16 + i * 8
      if (level > 0 || data.getUint32(entry, true) === RT_VERSION) target = data.getUint32(entry + 4, true)
    }
    if (target === null || target >= 0x80000000 !== level < 2) return null
    at = section.root + (target % 0x80000000)
  }
  const start = data.getUint32(at, true) - section.address
  const size = data.getUint32(at + 4, true)
  if (start < 0 || start + size > section.bytes.length) return null
  return section.bytes.subarray(start, start + size)
}

interface Node {
  key: string
  /** Where the value, else the first child, begins. */
  body: number
  valueLength: number
  end: number
}

const align = (offset: number): number => (offset + 3) & ~3

/** A UTF-16 string from `at` to its NUL, or to `end`. */
function text(data: DataView, at: number, end: number): { value: string; next: number } {
  let value = ''
  let next = at
  for (; next + 2 <= end; next += 2) {
    const unit = data.getUint16(next, true)
    if (unit === 0) return { value, next: next + 2 }
    value += String.fromCharCode(unit)
  }
  return { value, next }
}

/** The nodes that follow one another from `from` to `end`. */
function nodes(data: DataView, from: number, end: number): Node[] {
  const found: Node[] = []
  for (let at = align(from); at + 6 <= end && found.length < MAX_STRINGS; ) {
    const length = data.getUint16(at, true)
    // A node shorter than its own head would never advance.
    if (length < 6 || at + length > end) break
    const key = text(data, at + 6, at + length)
    found.push({ key: key.value, body: align(key.next), valueLength: data.getUint16(at + 2, true), end: at + length })
    at = align(at + length)
  }
  return found
}

/** The strings of the first language table that has any, by name; null when the file has none or cannot be understood. */
export function versionStrings(read: ReadAt): Map<string, string> | null {
  try {
    const resource = versionResource(read)
    if (!resource) return null
    const data = view(resource)
    const root = nodes(data, 0, resource.length)[0]
    if (root?.key !== 'VS_VERSION_INFO') return null
    for (const info of nodes(data, root.body + root.valueLength, root.end)) {
      if (info.key !== 'StringFileInfo') continue
      for (const table of nodes(data, info.body, info.end)) {
        const strings = new Map(nodes(data, table.body, table.end).map((entry) => [entry.key, text(data, entry.body, entry.end).value] as const))
        if (strings.size > 0) return strings
      }
    }
    return null
  } catch (error) {
    // A DataView refuses to read past the end: a file cut short. The caller logs it with the path; anything else is a defect and goes up.
    if (error instanceof RangeError) return null
    throw error
  }
}
