// The translation files that come with the application (resources/translation/, scripts/translation-models.cjs): the engine's binary and the French ↔
// English models, the same files on the three systems. What they must be is written in the code (bundled.json), not in a file beside them, and each is
// checked against it at each load. One that does not match is set aside for the session: its pair is then offered for download like any other.

import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { packFolder, parseManifest, type InstalledPack, type PackManifest } from '@shared/translate-local'
import { RUNTIME_FOLDER, readChecked } from './pack-store'
import LIST from './bundled.json'

interface BundledFile {
  name: string
  size: number
  sha256: string
}

export interface BundledList {
  runtime: { version: string; file: BundledFile }
  packs: ReadonlyArray<{ from: string; to: string; version: string; files: ReadonlyArray<BundledFile & { role: string }> }>
}

const RUNTIME = 'runtime'

const exists = async (path: string): Promise<boolean> => {
  try {
    await stat(path)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`[translate] cannot look at ${path}:`, error instanceof Error ? error.message : String(error))
    return false
  }
}

/** Where the built application keeps them (electron-builder.yml, `extraResources`); none from the sources. */
export const bundledFolder = (where: { built: boolean; resourcesPath: string }): string | null => (where.built ? join(where.resourcesPath, 'translation') : null)

export class BundledTranslation {
  private readonly rejected = new Set<string>()

  constructor(
    readonly root: string,
    private readonly list: BundledList = LIST
  ) {}

  /** The folder and the manifest of a shipped pair; null when the application ships none, or it was found wrong. */
  pack(from: string, to: string): { dir: string; manifest: PackManifest } | null {
    const found = this.list.packs.find((pack) => pack.from === from && pack.to === to)
    if (!found || this.rejected.has(packFolder(from, to))) return null
    const files = found.files.map(({ role, name, size, sha256 }) => ({ role, name, size, sha256 }))
    const manifest = parseManifest({ schema: 1, engine: 'bergamot', from, to, version: found.version, files })
    return manifest ? { dir: join(this.root, packFolder(from, to)), manifest } : null
  }

  /** The shipped packs there are on the disk. A build from the sources has none; a file missing beside others is found at the load. */
  async packs(): Promise<InstalledPack[]> {
    const packs: InstalledPack[] = []
    for (const { from, to } of this.list.packs) {
      const shipped = this.pack(from, to)
      if (!shipped) continue
      const present = await Promise.all(shipped.manifest.files.map((file) => exists(join(shipped.dir, file.name))))
      if (!present.includes(true)) continue
      const bytes = shipped.manifest.files.reduce((sum, file) => sum + file.size, 0)
      packs.push({ from, to, engine: 'bergamot', version: shipped.manifest.version, bytes, verified: false, folder: `bundled/${packFolder(from, to)}`, bundled: true })
    }
    return packs
  }

  /** A shipped pair whose files do not match what they must be. */
  reject(from: string, to: string): void {
    this.rejected.add(packFolder(from, to))
  }

  private get runtimePath(): string {
    return join(this.root, RUNTIME_FOLDER, this.list.runtime.file.name)
  }

  async hasRuntime(): Promise<boolean> {
    return !this.rejected.has(RUNTIME) && (await exists(this.runtimePath))
  }

  /** The shipped binary, checked on the very bytes returned. Throws `bundled-runtime-missing`, `-size` or `-fingerprint`, and sets it aside. */
  async readRuntime(): Promise<Uint8Array> {
    try {
      return await readChecked(this.runtimePath, this.list.runtime.file.size, this.list.runtime.file.sha256, 'bundled-runtime')
    } catch (error) {
      this.rejected.add(RUNTIME)
      console.warn('[translate] the engine shipped with the application cannot be used:', error instanceof Error ? error.message : String(error))
      throw error
    }
  }
}
