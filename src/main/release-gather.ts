// The seven files of the Windows and Linux beta (docs/community/release-process.md): their published names and what is wrong with a folder of them.
// Pure; scripts/gather-release-files.mjs reads the folder, renames, sums and asks `gh` for each attestation.

/** `…-linux-x86_64-UNSIGNED-check-build.AppImage`, as CI names a file, to the name it is published under. A name already published stays. */
export const publishedBetaName = (name: string): string =>
  name.replace('UNSIGNED-check-build', 'beta-unsigned').replace('-linux-x86_64-', '-linux-x64-').replace('-linux-amd64-', '-linux-x64-')

/** The seven names of a version, the only ones a Release of it takes. */
export function betaNames(version: string): string[] {
  const linux = ['x64-beta-unsigned.deb', 'x64-beta-unsigned.AppImage', 'x64-beta-unsigned.rpm', 'arm64-beta-unsigned.deb', 'arm64-beta-unsigned.AppImage']
  return [...['x64', 'arm64'].map((arch) => `Lucium-Setup-${version}-${arch}-beta-unsigned.exe`), ...linux.map((end) => `Lucium-${version}-linux-${end}`)]
}

/** What the files of a folder are not: a file missing, or one that is not of this version. `SHA256SUMS.txt` is the folder's own. */
export function gatherProblems(names: readonly string[], version: string): string[] {
  const wanted = betaNames(version)
  const there = names.filter((name) => name !== 'SHA256SUMS.txt' && !name.startsWith('.'))
  return [
    ...wanted.filter((name) => !there.includes(name)).map((name) => `missing: ${name}`),
    ...there.filter((name) => !wanted.includes(name)).map((name) => `not a file of ${version}: ${name}`)
  ]
}
