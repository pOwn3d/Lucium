// Checks, at each launch of the built application, the scripts that app.asar leaves outside itself (app.asar.unpacked/: the preloads of the pages).
//
// Why: the fuse EnableEmbeddedAsarIntegrityValidation makes Electron hash the header of app.asar and compare it with ElectronAsarIntegrity of
// Info.plist, but a file beside the archive is read from the disk as it is, and a preload runs before the scripts of every page, frame or worker it is
// given to. The header keeps the SHA-256 of each of those files (written by @electron/asar), and the header is what the fuse seals: comparing the files
// with it needs no second list to keep (no hash copied into Info.plist), and a changed file is told from a changed archive.
// `pnpm verify:app` does the same comparison on a package (verify-app.ts, `unpackedScriptProblems`); this does it on the installed copy, where a
// process that can write to the folder of the application is the case it answers. It is no boundary against one that rewrites the whole bundle,
// Info.plist and signature included: that one is stopped by the system's checks of the signature, not here.
//
// app.asar is read with `original-fs`, never with Node's `fs`: inside Electron the latter takes an archive for a folder and cannot open it (EISDIR),
// so the check of 1.1.25 found "no archive" in every built application, which then did not start.
//
// The launch ends with its line on the standard error and, on macOS when nobody can read it, with a box of the system (launch-refusal.ts).
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { PlainFs } from './engine/unpacked-integrity'

/** A file the archive leaves outside, with the SHA-256 its header keeps of it (none when the header keeps none). */
export interface UnpackedSeal {
  /** The path inside the archive, without a leading slash (the same one under app.asar.unpacked/). */
  path: string
  hash?: string
}

/** The header of this application is a few hundred kilobytes; a length that is not plausible is not read. */
const HEADER_MAX_BYTES = 64 * 1024 * 1024

/**
 * A native module is signed after the archive is made, so its hash in the header is the one of the unsigned file: it cannot be compared here.
 * Nothing checks it at launch: the main process runs with library validation off (the Widevine module, docs/drm.md section 8), so what protects
 * these files is the seal of the signed bundle that Gatekeeper reads and the right macOS asks to write into an installed application.
 */
const isSignedAfterPacking = (path: string): boolean => /\.(node|dylib)$/.test(path)

/** The SHA-256 the header keeps of a file, lower case, or undefined. */
function sealedHash(child: object): string | undefined {
  const integrity = (child as { integrity?: unknown }).integrity
  if (typeof integrity !== 'object' || integrity === null) return undefined
  const { algorithm, hash } = integrity as { algorithm?: unknown; hash?: unknown }
  return algorithm === 'SHA256' && typeof hash === 'string' && /^[0-9a-f]{64}$/i.test(hash) ? hash.toLowerCase() : undefined
}

/** The files the archive at `file` leaves outside itself, or null when `file` is missing or is not an asar archive. */
export function readUnpackedSeals(file: string, fs: PlainFs): UnpackedSeal[] | null {
  let fd: number
  try {
    fd = fs.openSync(file, 'r')
  } catch {
    return null
  }
  try {
    const head = Buffer.alloc(16)
    if (fs.readSync(fd, head, 0, 16, 0) !== 16 || head.readUInt32LE(0) !== 4) return null
    const length = head.readUInt32LE(12)
    if (length === 0 || length > HEADER_MAX_BYTES) return null
    const body = Buffer.alloc(length)
    if (fs.readSync(fd, body, 0, length, 16) !== length) return null
    let tree: unknown
    try {
      tree = JSON.parse(body.toString('utf8'))
    } catch {
      return null
    }
    const seals: UnpackedSeal[] = []
    const walk = (node: unknown, prefix: string): void => {
      if (typeof node !== 'object' || node === null) return
      const files = (node as { files?: unknown }).files
      if (typeof files !== 'object' || files === null) return
      for (const [name, child] of Object.entries(files as Record<string, unknown>)) {
        if (typeof child !== 'object' || child === null) continue
        const path = prefix === '' ? name : `${prefix}/${name}`
        if ('files' in child) walk(child, path)
        else if (!('link' in child) && (child as { unpacked?: unknown }).unpacked === true) {
          const hash = sealedHash(child)
          seals.push({ path, ...(hash ? { hash } : {}) })
        }
      }
    }
    walk(tree, '')
    return seals
  } finally {
    fs.closeSync(fd)
  }
}

/**
 * What is wrong with the files left outside the archive, compared with the header. `read` answers the bytes of a file of app.asar.unpacked, null when
 * it is not there. A file whose hash the header does not keep is not judged here (`pnpm verify:app` refuses such a package before it is handed out).
 */
export function unpackedFileProblems(seals: readonly UnpackedSeal[], read: (path: string) => Buffer | null): string[] {
  const problems: string[] = []
  for (const seal of seals) {
    if (isSignedAfterPacking(seal.path) || !seal.hash) continue
    const bytes = read(seal.path)
    if (bytes === null) {
      problems.push(`${seal.path} is not in app.asar.unpacked`)
      continue
    }
    const found = createHash('sha256').update(bytes).digest('hex')
    if (found !== seal.hash) problems.push(`${seal.path} is not the file app.asar was made with (SHA-256 ${found}, the header says ${seal.hash})`)
  }
  return problems
}

/**
 * What is wrong with the files of `resources` (the folder of app.asar) left outside the archive; empty when all is as the archive was made.
 * Only on macOS: that is the one system where the check was proved on a real package (the one verified at /Applications/Lucium.app). On Linux the first
 * packages (x64, arm64, Fedora) were refused at launch with "app.asar is missing or is not an asar archive", and Windows has not been tried: the check
 * stays off there until it is shown on a real package of each, and `pnpm verify:app` still compares the files on the package before it is handed out.
 */
export function checkUnpackedFiles(resources: string, platform: string = process.platform, load: (id: string) => unknown = createRequire(__filename)): string[] {
  if (platform !== 'darwin') return []
  // Electron's `fs` that does not look into archives (see the top of this file).
  const fs = load('original-fs') as PlainFs
  const seals = readUnpackedSeals(join(resources, 'app.asar'), fs)
  if (seals === null) return [`${join(resources, 'app.asar')} is missing or is not an asar archive`]
  return unpackedFileProblems(seals, (path) => {
    try {
      return fs.readFileSync(join(resources, 'app.asar.unpacked', ...path.split('/')))
    } catch {
      // Not there, or not readable: reported as a missing script, which stops the launch.
      return null
    }
  })
}

/** The line the launch ends with. */
export const tamperedMessage = (problems: readonly string[]): string =>
  `[launch] refused: the files this application carries outside app.asar are not the ones it was built with, so it does not start (${problems.join('; ')}). Install Lucium again from the official download page.`
