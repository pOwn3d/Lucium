// The one job that may mint a token and write an attestation, in windows.yml and linux.yml. Its rights must not spread to a job that installs or
// runs code, it must stay on tags, and it must attest the artifact of its own run without building, signing or publishing anything.
import { readdirSync, readFileSync } from 'node:fs'
import { matchesGlob } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = (relative: string): string => fileURLToPath(new URL(`../../${relative}`, import.meta.url))
/** The file without its comment lines. */
const code = (file: string): string =>
  readFileSync(here(`.github/workflows/${file}`), 'utf8')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n')

/** The text of one job: from `  <id>:` to the next job. */
const job = (file: string, id: string): string => new RegExp(`^ {2}${id}:\\n([\\s\\S]*?)(?=^ {2}[a-z][a-z0-9-]*:\\n|(?![\\s\\S]))`, 'm').exec(code(file))?.[1]?.trimEnd() ?? ''

const WORKFLOWS = [
  { file: 'windows.yml', suffix: 'Windows', needs: 'installer', source: ['pattern: lucium-win-*UNSIGNED-check-build', 'merge-multiple: true'] },
  { file: 'linux.yml', suffix: 'Linux', needs: 'packages', source: ['pattern: lucium-linux-*-UNSIGNED-check-build', 'merge-multiple: true'] }
]

describe('the provenance attestation of the Windows and Linux files', () => {
  // Compared whole: a step, a right or a condition added to the job fails here.
  it.each(WORKFLOWS)('$file: after $needs, on a tag only, three rights, two pinned actions and nothing else', ({ file, suffix, needs, source }) => {
    expect(job(file, 'attest')).toBe(
      [
        `    name: Attestation (${suffix})`,
        `    needs: ${needs}`,
        "    if: ${{ github.ref_type == 'tag' }}",
        '    runs-on: ubuntu-24.04',
        '    timeout-minutes: 10',
        '    permissions:',
        '      contents: read',
        '      id-token: write',
        '      attestations: write',
        '    steps:',
        '      - uses: actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2',
        '        with:',
        ...source.map((line) => `          ${line}`),
        '          path: attested/',
        '      - uses: actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6 # v4.2.2',
        '        with:',
        '          subject-path: attested/*-UNSIGNED-check-build.*'
      ].join('\n')
    )
  })

  it('windows.yml: downloads the installer of every leg of the matrix, so that no .exe is left without its attestation', () => {
    const artifacts = [...job('windows.yml', 'installer').matchAll(/^ {12}artifact: (\S+)$/gm)].map((match) => match[1] ?? '')
    const pattern = /pattern: (\S+)/.exec(job('windows.yml', 'attest'))?.[1] ?? ''
    expect(artifacts).toHaveLength(2)
    for (const artifact of artifacts) expect(matchesGlob(artifact, pattern), artifact).toBe(true)
  })

  it('is the only place of these two workflows with those rights, and no other workflow writes an attestation', () => {
    for (const { file } of WORKFLOWS) {
      const rest = code(file).replace(job(file, 'attest'), '')
      expect(rest, file).not.toMatch(/id-token|attestations|write-all/)
    }
    const attesting = readdirSync(here('.github/workflows')).filter((file) => /^\s+attestations: write(?:[ \t]+#.*)?$|uses: actions\/attest/m.test(code(file)))
    expect(attesting.sort()).toEqual(['linux.yml', 'windows.yml'])
  })
})
