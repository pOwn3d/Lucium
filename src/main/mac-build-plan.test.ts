import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { onWindows } from './windows.test-support'
import { archFromArgs, archOfMacTarget, archiveNameFor, attestationNameFor, buildFolderOf, buildRecordNameFor, builderArchArgs, carriesShortcuts, dmgNameFor, ecsFolderName, ecsZipName, hostProblem, KOFFI_X64_INSTALL, koffiProblem, macArchOf, macTargetOf, nativeBuildArgs } from './mac-build-plan'

// The hosts are arguments: these tests play a Mac of either processor, a Linux runner and a Windows one, whatever machine they run on.
const MAC_ARM = { platform: 'darwin', arch: 'arm64' }
const MAC_INTEL = { platform: 'darwin', arch: 'x64' }

describe('archFromArgs', () => {
  it('is arm64 when --arch is not given, exactly as the scripts always built', () => {
    expect(archFromArgs([])).toEqual({ arch: 'arm64' })
    expect(archFromArgs(['--castlabs-fuses', '--vmp'])).toEqual({ arch: 'arm64' })
  })

  it('reads x64 and arm64, in both spellings', () => {
    expect(archFromArgs(['--arch', 'x64'])).toEqual({ arch: 'x64' })
    expect(archFromArgs(['--vmp', '--arch=x64'])).toEqual({ arch: 'x64' })
    expect(archFromArgs(['--arch', 'arm64'])).toEqual({ arch: 'arm64' })
  })

  it('refuses any other word, a missing one, and universal: two archives, no universal binary', () => {
    for (const argv of [['--arch', 'universal'], ['--arch', 'x86_64'], ['--arch'], ['--arch='], ['--arch', 'constructor']]) expect('problem' in archFromArgs(argv), argv.join(' ')).toBe(true)
    expect(archFromArgs(['--arch', 'universal'])).toEqual({ problem: expect.stringContaining('no universal binary') })
  })
})

describe('hostProblem', () => {
  it('keeps the Apple silicon build on an Apple silicon Mac, as before', () => {
    expect(hostProblem('arm64', MAC_ARM)).toBeNull()
    expect(hostProblem('arm64', MAC_INTEL)).toBe('this builds the Apple silicon application, on a Mac')
  })

  it('lets the Intel build be made on either Mac, and on nothing else', () => {
    expect(hostProblem('x64', MAC_ARM)).toBeNull()
    expect(hostProblem('x64', MAC_INTEL)).toBeNull()
    for (const platform of ['linux', 'win32']) {
      expect(hostProblem('x64', { platform, arch: 'x64' }), platform).toBe('this builds the Intel application, on a Mac')
      expect(hostProblem('arm64', { platform, arch: 'arm64' }), platform).toBe('this builds the Apple silicon application, on a Mac')
    }
  })
})

describe('what the build asks of each processor', () => {
  it('gives the native helpers the --arch of the build, and electron-builder nothing for Apple silicon', () => {
    expect(nativeBuildArgs('arm64')).toEqual([['native/vault-keychain/build.sh', '--arch', 'arm64'], ['native/vault-xpc/build.sh', '--arch', 'arm64'], ['native/system-translate/build.sh', '--arch', 'arm64'], ['native/ocr-vision/build.sh', '--arch', 'arm64'], ['native/spotlight/build.sh', '--arch', 'arm64'], ['native/shortcuts/build.sh', '--arch', 'arm64']])
    expect(nativeBuildArgs('x64').map((args) => args.at(-1))).toEqual(['x64', 'x64', 'x64', 'x64', 'x64', 'x64'])
    expect(builderArchArgs('arm64')).toEqual([])
    expect(builderArchArgs('x64')).toEqual(['--x64'])
  })

  it('names the folder of the app, the engine folder and the castLabs archive per processor, the Apple silicon names unchanged', () => {
    expect(buildFolderOf('arm64')).toBe('mac-arm64')
    expect(buildFolderOf('x64')).toBe('mac-x64')
    expect(ecsFolderName('45.5.0', 'arm64')).toBe('ecs-45.5.0')
    expect(ecsFolderName('45.5.0', 'x64')).toBe('ecs-45.5.0-x64')
    expect(ecsZipName('v45.5.0+wvcus', 'arm64')).toBe('electron-v45.5.0+wvcus-darwin-arm64.zip')
    expect(ecsZipName('v45.5.0+wvcus', 'x64')).toBe('electron-v45.5.0+wvcus-darwin-x64.zip')
  })
})


describe('the names of a Mac build', () => {
  it('are the Apple silicon ones when no architecture is given, exactly as before', () => {
    expect(archiveNameFor('1.2.3')).toBe('Lucium-1.2.3-arm64.zip')
    expect(dmgNameFor('1.2.3')).toBe('Lucium-1.2.3-arm64.dmg')
    expect(buildRecordNameFor('1.2.3')).toBe('Lucium-1.2.3-arm64.build.json')
    expect(attestationNameFor('1.2.3')).toBe('Lucium-1.2.3-arm64.attestation.json')
    expect(buildFolderOf()).toBe('mac-arm64')
    expect(macTargetOf()).toBe('darwin-arm64')
  })

  it('carry x64 for an Intel build, and never mix the two', () => {
    expect(archiveNameFor('1.2.3', 'x64')).toBe('Lucium-1.2.3-x64.zip')
    expect(dmgNameFor('1.2.3', 'x64')).toBe('Lucium-1.2.3-x64.dmg')
    expect(buildRecordNameFor('1.2.3', 'x64')).toBe('Lucium-1.2.3-x64.build.json')
    expect(attestationNameFor('1.2.3', 'x64')).toBe('Lucium-1.2.3-x64.attestation.json')
    expect(buildFolderOf('x64')).toBe('mac-x64')
    expect(macTargetOf('x64')).toBe('darwin-x64')
  })
})

describe('carriesShortcuts', () => {
  const lucium = { trial: false, asLucium: true, apple: false, built: true }
  it('puts the extension in the application named Lucium, and only there', () => {
    expect(carriesShortcuts(lucium)).toBe(true)
    expect(carriesShortcuts({ ...lucium, asLucium: false })).toBe(false)
    expect(carriesShortcuts({ ...lucium, trial: true })).toBe(false)
  })
  it('leaves it out of a build for this Mac when build.sh left it out (no Xcode, no identity)', () => {
    expect(carriesShortcuts({ ...lucium, built: false })).toBe(false)
  })
  it('still asks for it in a build that goes to Apple, so that the copy fails', () => {
    expect(carriesShortcuts({ ...lucium, apple: true, built: false })).toBe(true)
  })
})

describe('macArchOf and archOfMacTarget', () => {
  it('know the two processors and nothing else, not even the words of Object.prototype', () => {
    expect(macArchOf('arm64')).toBe('arm64')
    expect(macArchOf('x64')).toBe('x64')
    for (const word of ['x86_64', 'universal', 'ia32', '', 'constructor', '__proto__', 4, undefined, null]) expect(macArchOf(word), String(word)).toBeNull()
    expect(archOfMacTarget('darwin-x64')).toBe('x64')
    expect(archOfMacTarget('darwin-arm64')).toBe('arm64')
    for (const id of ['win32-x64', 'darwin-', 'darwin-universal', 'linux-arm64', 'darwin-constructor']) expect(archOfMacTarget(id), id).toBeNull()
  })
})

// The native helpers' build.sh: only the reading of --arch is run here (a word that names no processor stops before anything is compiled); `x64` is read as text,
// since running it on a Mac would compile the helper. All take the same words and map x64 to x86_64.
describe('native/*/build.sh --arch', () => {
  const scripts = ['vault-keychain', 'vault-xpc', 'system-translate', 'ocr-vision', 'spotlight', 'shortcuts'].map((name) => ({ name, path: fileURLToPath(new URL(`../../native/${name}/build.sh`, import.meta.url)) }))

  it('map x64 to x86_64, arm64 to arm64 and universal to both, in each helper', () => {
    for (const { name, path } of scripts) {
      const text = readFileSync(path, 'utf8')
      expect(text, name).toContain('  x64) targets="x86_64" ;;')
      expect(text, name).toContain('  arm64) targets="arm64" ;;')
      expect(text, name).toContain('  universal) targets="arm64 x86_64" ;;')
      expect(text, name).toContain('--arch is arm64, x64 or universal')
    }
  })

  it.skipIf(onWindows)('stop at the arguments, before any build, for a word that is no processor', () => {
    for (const { name, path } of scripts) {
      const run = spawnSync('bash', [path, '--arch', 'ppc'], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin' } })
      expect(run.status, name).toBe(2)
      expect(run.stderr, name).toContain('--arch is arm64, x64 or universal')
    }
  })
})

describe('koffi on an Intel build', () => {
  const installed = ['koffi@3.3.8', '@koromix+koffi-darwin-arm64@3.3.8']

  it('is refused when its x64 binary is not installed, and never asked of the Apple silicon build', () => {
    expect(koffiProblem('x64', installed)).toContain(KOFFI_X64_INSTALL)
    expect(koffiProblem('x64', [])).toContain('@koromix/koffi-darwin-x64 is not installed')
    expect(koffiProblem('x64', [...installed, '@koromix+koffi-darwin-x64@3.3.8'])).toBeNull()
    // The same on every host: the answer depends on the packages named, not on where this runs.
    for (const names of [[], installed, [...installed, '@koromix+koffi-linux-x64@3.3.8']]) expect(koffiProblem('arm64', names)).toBeNull()
    expect(koffiProblem('x64', ['@koromix+koffi-linux-x64@3.3.8'])).not.toBeNull()
    expect(KOFFI_X64_INSTALL).toBe('pnpm install --frozen-lockfile --ignore-scripts --cpu=arm64,x64')
  })
})
