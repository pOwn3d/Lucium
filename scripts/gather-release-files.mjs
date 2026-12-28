// Gathers the seven files of the Windows and Linux beta, downloaded from the runs of CI into one folder (docs/community/release-process.md).
// It renames them to their published names, refuses a folder that does not hold exactly those of the version, verifies the provenance attestation of
// each with `gh` (which asks GitHub), and writes SHA256SUMS.txt beside them. It uploads, publishes and deploys nothing.
//
//   node scripts/gather-release-files.mjs <folder> --tag vX.Y.Z [--no-attestation]     (--tag winlinux-X.Y.Z when there is one)
//
// --no-attestation is for the files that have none (an older tag, the runs of a version pull request): the output says they were not verified.
// Exit code: 0 done, 1 a file is missing, foreign or not attested, 2 the arguments are wrong.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

process.removeAllListeners('warning')
process.on('warning', (warning) => {
  if (/** @type {NodeJS.ErrnoException} */ (warning).code !== 'MODULE_TYPELESS_PACKAGE_JSON') console.error(`${warning.name}: ${warning.message}`)
})
const { betaNames, gatherProblems, publishedBetaName } = await import('../src/main/release-gather.ts')

const [folderArg, flag, tag, ...rest] = process.argv.slice(2)
const version = /^(?:v|winlinux-)(\d+\.\d+\.\d+)$/.exec(tag ?? '')?.[1]
if (!folderArg || flag !== '--tag' || !version || rest.some((word) => word !== '--no-attestation')) {
  console.error('Usage: node scripts/gather-release-files.mjs <folder> --tag vX.Y.Z [--no-attestation]')
  process.exit(2)
}
const folder = resolve(folderArg)
for (const name of readdirSync(folder)) {
  const published = publishedBetaName(name)
  if (published === name) continue
  if (existsSync(join(folder, published))) {
    console.error(`FAIL ${published} is already there: ${name} is not renamed over it`)
    process.exit(1)
  }
  renameSync(join(folder, name), join(folder, published))
}
const problems = gatherProblems(readdirSync(folder), version)
for (const problem of problems) console.error(`FAIL ${problem}`)
if (problems.length > 0) process.exit(1)

if (rest.includes('--no-attestation')) console.log('NOT VERIFIED: no provenance attestation was checked')
else {
  for (const name of betaNames(version)) {
    const workflow = name.endsWith('.exe') ? 'windows.yml' : 'linux.yml'
    const done = spawnSync('gh', ['attestation', 'verify', join(folder, name), '--repo', 'pOwn3d/Lucium', '--source-ref', `refs/tags/${tag}`, '--signer-workflow', `pOwn3d/Lucium/.github/workflows/${workflow}`], { stdio: 'inherit' })
    if (done.status !== 0) {
      console.error(`FAIL the attestation of ${name} is not verified${done.error ? `: ${done.error.message}` : ''}`)
      process.exit(1)
    }
  }
}
const sums = betaNames(version).map((name) => `${createHash('sha256').update(readFileSync(join(folder, name))).digest('hex')}  ${name}`)
writeFileSync(join(folder, 'SHA256SUMS.txt'), `${sums.join('\n')}\n`)
console.log(sums.join('\n'))
