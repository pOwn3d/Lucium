// Builds the smallest Windows executable that carries a VERSIONINFO resource, for the tests of pe-version.ts and of the import on Windows.
// Not part of the application (electron-builder.yml leaves `*test-support*` out of the package).

const align = (n: number): number => (n + 3) & ~3
const utf16 = (text: string): Buffer => Buffer.from(`${text}\0`, 'utf16le')

/** One node of VS_VERSIONINFO: its length, the length of its value, whether it is text, its key, its value, its children. */
function node(key: string, value: Buffer, isText: boolean, children: Buffer[] = []): Buffer {
  const head = Buffer.alloc(6)
  const parts = [head, utf16(key)]
  let length = 6 + parts[1]!.length
  const add = (part: Buffer): void => {
    const padding = align(length) - length
    parts.push(Buffer.alloc(padding), part)
    length += padding + part.length
  }
  if (value.length > 0) add(value)
  for (const child of children) add(child)
  head.writeUInt16LE(length, 0)
  head.writeUInt16LE(isText ? value.length / 2 : value.length, 2)
  head.writeUInt16LE(isText ? 1 : 0, 4)
  return Buffer.concat(parts)
}

/** Where the resource section sits in the file, and the address it is loaded at: different on purpose, as in a real executable. */
const RAW = 0x400
const RVA = 0x3000

/** An executable whose version resource holds these strings; `null`: a resource section with no version in it. */
export function peWithVersion(strings: Record<string, string> | null, options: { pe32?: boolean } = {}): Buffer {
  const table = node('040904b0', Buffer.alloc(0), true, Object.entries(strings ?? {}).map(([key, value]) => node(key, utf16(value), true)))
  const version = node('VS_VERSION_INFO', Buffer.alloc(52), false, [node('StringFileInfo', Buffer.alloc(0), true, [table])])

  // Resource directory: type → name → language → data entry, then the data.
  const section = Buffer.alloc(0x58 + version.length)
  const directory = (at: number, id: number, target: number): void => {
    section.writeUInt16LE(1, at + 14)
    section.writeUInt32LE(id, at + 16)
    section.writeUInt32LE(target >>> 0, at + 20)
  }
  directory(0x00, strings === null ? 3 : 16, 0x80000000 + 0x18)
  directory(0x18, 1, 0x80000000 + 0x30)
  directory(0x30, 1033, 0x48)
  section.writeUInt32LE(RVA + 0x58, 0x48)
  section.writeUInt32LE(version.length, 0x4c)
  version.copy(section, 0x58)

  const optionalSize = options.pe32 ? 224 : 240
  const header = Buffer.alloc(RAW)
  header.write('MZ', 0)
  header.writeUInt32LE(0x80, 0x3c)
  header.write('PE\0\0', 0x80)
  header.writeUInt16LE(1, 0x86)
  header.writeUInt16LE(optionalSize, 0x94)
  const optional = 0x98
  header.writeUInt16LE(options.pe32 ? 0x10b : 0x20b, optional)
  const directories = optional + (options.pe32 ? 96 : 112)
  header.writeUInt32LE(16, directories - 4)
  header.writeUInt32LE(RVA, directories + 2 * 8)
  header.writeUInt32LE(section.length, directories + 2 * 8 + 4)
  const row = optional + optionalSize
  header.write('.rsrc', row)
  header.writeUInt32LE(section.length, row + 8)
  header.writeUInt32LE(RVA, row + 12)
  header.writeUInt32LE(section.length, row + 16)
  header.writeUInt32LE(RAW, row + 20)
  return Buffer.concat([header, section])
}
