// What differs between the Apple silicon build and the Intel one in the build scripts (scripts/package-drm.mjs, scripts/electron-upgrade.mjs,
// scripts/build-drm-release.sh), as pure functions of the architecture, so that a test can play both builds on any host. The Apple silicon answers are
// the ones the scripts always gave. Nothing here builds, signs or reads the machine: the host is an argument.
//
// Self-contained on purpose: the scripts run it as TypeScript with Node alone (no alias, no extension rewriting), so it imports nothing of the project, as
// update-feed-file.ts does. The files that name an archive keep their own copy of these names (publish-update.ts, release-gate.ts, make-dmg.ts), and
// mac-arch-names.test.ts keeps every copy equal to this one.

/** The processors a Mac build exists for: `process.arch`'s words. */
export const MAC_ARCHES = ['arm64', 'x64'] as const
export type MacArch = (typeof MAC_ARCHES)[number]

/** The architecture a word names, or null (a word of Object.prototype names none). */
export const macArchOf = (word: unknown): MacArch | null => (typeof word === 'string' ? (MAC_ARCHES.find((arch) => arch === word) ?? null) : null)

/** The folder under `dist-drm/` where the app that is signed and checked lies. */
export const buildFolderOf = (arch: MacArch = 'arm64'): string => `mac-${arch}`

/** The id of the system of a Mac build (`updates/<id>/`), and the architecture of such an id. */
export const macTargetOf = (arch: MacArch = 'arm64'): string => `darwin-${arch}`
export const archOfMacTarget = (id: string): MacArch | null => (id.startsWith('darwin-') ? macArchOf(id.slice('darwin-'.length)) : null)

/** The files of a Mac build: the archive Squirrel.Mac installs, the disk image people download, the record of the commit, the attestation of the trial. */
export const archiveNameFor = (version: string, arch: MacArch = 'arm64'): string => `Lucium-${version}-${arch}.zip`
export const dmgNameFor = (version: string, arch: MacArch = 'arm64'): string => `Lucium-${version}-${arch}.dmg`
export const buildRecordNameFor = (version: string, arch: MacArch = 'arm64'): string => `Lucium-${version}-${arch}.build.json`
export const attestationNameFor = (version: string, arch: MacArch = 'arm64'): string => `Lucium-${version}-${arch}.attestation.json`

/** Reads `--arch <arm64|x64>` or `--arch=<…>` from `argv`: arm64 when absent, a problem for any other word (`universal` included: two archives, no universal binary). */
export function archFromArgs(argv: readonly string[]): { arch: MacArch } | { problem: string } {
  const at = argv.findIndex((arg) => arg === '--arch' || arg.startsWith('--arch='))
  if (at === -1) return { arch: 'arm64' }
  const given = argv[at] === '--arch' ? argv[at + 1] : (argv[at] as string).slice('--arch='.length)
  const arch = macArchOf(given)
  return arch ? { arch } : { problem: `--arch is arm64 or x64 (got ${JSON.stringify(given ?? '')}): one archive per processor, no universal binary` }
}

/** Why this host cannot build for `arch`, or null. The Apple silicon build stays on an Apple silicon Mac, as it was; the Intel one is cross-built on any Mac (the compilers take `-arch x86_64`). */
export function hostProblem(arch: MacArch, host: { platform: string; arch: string }): string | null {
  if (host.platform !== 'darwin') return `this builds the ${arch === 'x64' ? 'Intel' : 'Apple silicon'} application, on a Mac`
  return arch === 'arm64' && host.arch !== 'arm64' ? 'this builds the Apple silicon application, on a Mac' : null
}

/** The `--arch` the native helpers' build.sh take, one per helper (native/<name>/build.sh). */
export const NATIVE_HELPERS = ['vault-keychain', 'vault-xpc', 'system-translate', 'ocr-vision', 'spotlight', 'shortcuts'] as const
export const nativeBuildArgs = (arch: MacArch): string[][] => NATIVE_HELPERS.map((name) => [`native/${name}/build.sh`, '--arch', arch])

/**
 * Whether `package-drm.mjs` copies the extension of Shortcuts and its addon. The extension is named under Lucium's identifier. build.sh leaves it
 * out on a Mac without Xcode when nothing is signed: the build goes on without it. A build that goes to Apple asks for it all the same, and fails.
 */
export const carriesShortcuts = (build: { trial: boolean; asLucium: boolean; apple: boolean; built: boolean }): boolean =>
  !build.trial && build.asLucium && (build.apple || build.built)

/** The architecture flag of electron-builder: none for Apple silicon (its default on this Mac, unchanged), `--x64` for Intel. */
export const builderArchArgs = (arch: MacArch): string[] => (arch === 'x64' ? ['--x64'] : [])

/** The folder electron-builder wrote under `dist-drm/`, which the script moves to `mac-<arch>` (electron-builder names it `mac` for the architecture it was given or the host's). */
export const packagedFolder = 'mac'

/** The castLabs build the engine is read from, beside the Apple silicon one: `ecs-<version>` for arm64 (as always), `ecs-<version>-x64` for Intel. */
export const ecsFolderName = (version: string, arch: MacArch): string => (arch === 'x64' ? `ecs-${version}-x64` : `ecs-${version}`)

/** The archive of castLabs' release for the architecture (`electron-<tag>-darwin-<arch>.zip`). */
export const ecsZipName = (tag: string, arch: MacArch): string => `electron-${tag}-darwin-${arch}.zip`

/** The command that installs the optional binaries of the Intel processor beside the Apple silicon ones (`--cpu=x64` alone would drop the arm64 binaries of rolldown, oxlint and typescript, and `electron-vite build` would fail). One-off on purpose: a `supportedArchitectures` in pnpm-workspace.yaml would install the x64 build of every native module on the Linux arm64 runner too. */
export const KOFFI_X64_INSTALL = 'pnpm install --frozen-lockfile --ignore-scripts --cpu=arm64,x64'

/** Why an Intel build cannot go on: koffi's x64 binary (`@koromix/koffi-darwin-x64`) is not among the packages installed (`node_modules/.pnpm`), so the app would lack it without any error at build time. Null for arm64 or when it is there. */
export function koffiProblem(arch: MacArch, installed: readonly string[]): string | null {
  if (arch !== 'x64') return null
  return installed.some((name) => name.startsWith('@koromix+koffi-darwin-x64@')) ? null : `@koromix/koffi-darwin-x64 is not installed: the Intel app would lack koffi (window-share mode). Run \`${KOFFI_X64_INSTALL}\` first`
}
