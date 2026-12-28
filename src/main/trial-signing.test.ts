import { describe, expect, it } from 'vitest'
import { TRIAL_FUSES, CASTLABS_SET, fuseTrial } from './drm-fuse-trial'
import { signTrialCopy, trialAppProblem, trialNameProblem, trialSignatureProblem, type Ran, type TrialSignDeps } from './trial-signing'

const IDENTITY = 'Apple Development: Someone Example (ABCDE12345)'
const APP = '/build/essai/Lucium Essai.app'
const REQUIREMENT = 'designated => identifier "app.lucium.essai" and anchor apple generic'

type Fake = { plutilStatus?: number; detailsStatus?: number; shownStatus?: number; bundleId?: string; team?: string; requirement?: string; signStatus?: number; verifyStatus?: number; real?: string; asar?: Buffer }

/** An asar archive that holds one package.json, laid out as @electron/asar writes it; `entry` replaces what the header says of it. */
function asarWith(pkg: unknown, entry: object = {}): Buffer {
  // Another file first, so that the offset counts.
  const before = Buffer.from('not the package')
  const content = Buffer.from(JSON.stringify(pkg))
  const json = Buffer.from(JSON.stringify({ files: { 'package.json': { offset: String(before.length), size: content.length, ...entry } } }))
  const padded = Math.ceil(json.length / 4) * 4
  const head = Buffer.alloc(16)
  head.writeUInt32LE(4, 0)
  head.writeUInt32LE(padded + 8, 4)
  head.writeUInt32LE(padded + 4, 8)
  head.writeUInt32LE(json.length, 12)
  return Buffer.concat([head, json, Buffer.alloc(padded - json.length), before, content])
}

/** A codesign and a plutil that answer what a test says, and keep what they were asked. */
function fake(options: Fake = {}) {
  const calls: string[][] = []
  const ok = (stdout = '', stderr = ''): Ran => ({ status: 0, stdout, stderr })
  const deps: TrialSignDeps = {
    realpath: (path) => options.real ?? path,
    read: (path) => {
      // Where the links lead: the name is read there, so that only the guard under test refuses.
      if (path !== `${options.real ?? APP}/Contents/Resources/app.asar`) throw new Error(`ENOENT ${path}`)
      return options.asar ?? asarWith({ name: 'lucium', productName: 'Lucium Essai' })
    },
    run: (command, args) => {
      calls.push([command, ...args])
      if (command === 'plutil') return { ...ok(`${options.bundleId ?? 'app.lucium.essai'}\n`), status: options.plutilStatus ?? 0 }
      if (args.includes('--sign')) return { status: options.signStatus ?? 0, stdout: '', stderr: 'errSecInternalComponent' }
      if (args.includes('--verify')) return { status: options.verifyStatus ?? 0, stdout: '', stderr: 'invalid signature' }
      if (args.includes('-r-')) return { ...ok(`${options.requirement ?? REQUIREMENT}\n`, `Executable=${APP}\n`), status: options.shownStatus ?? 0 }
      return { ...ok('', `Identifier=app.lucium.essai\nTeamIdentifier=${options.team ?? 'TEAM012345'}\n`), status: options.detailsStatus ?? 0 }
    }
  }
  const signatures = () => calls.filter((call) => call.includes('--sign'))
  return { deps, calls, signatures }
}

describe('the signature of a trial copy', () => {
  it('puts the Apple Development identity on the whole copy and reads it back', () => {
    const { deps, signatures } = fake()
    expect(signTrialCopy(deps, APP, IDENTITY)).toEqual({ ok: true, app: APP, requirement: REQUIREMENT })
    expect(signatures()).toEqual([['codesign', '--force', '--deep', '--timestamp=none', '--sign', IDENTITY, APP]])
  })

  it.each([
    undefined,
    '',
    '-',
    'Developer ID Application: Someone Example (ABCDE12345)',
    // A part of a name: codesign would take it, and could match the identity of the distribution.
    'Someone Example',
    'ABCDE12345',
    'Apple Development: Someone Example',
    // Something before or after a whole name.
    'x Apple Development: Someone Example (ABCDE12345)',
    'Apple Development: Someone Example (ABCDE12345) x'
  ])('signs nothing with the identity %j', (identity) => {
    const { deps, calls } = fake()
    expect(signTrialCopy(deps, APP, identity).ok).toBe(false)
    expect(calls).toEqual([])
  })

  it.each(['app.lucium.browser', 'app.lucium.browser.drm', 'app.lucium.essai.other', 'com.app.lucium.essai', 'com.example.app'])('signs nothing over %s', (bundleId) => {
    const { deps, signatures } = fake({ bundleId })
    expect(signTrialCopy(deps, APP, IDENTITY).ok).toBe(false)
    expect(signatures()).toEqual([])
  })

  it.each(['/Applications/Lucium Essai.app', '/Users/someone/Applications/Lucium Essai.app'])('signs nothing that a link leads to %s', (real) => {
    const { deps, signatures } = fake({ real })
    expect(signTrialCopy(deps, APP, IDENTITY)).toMatchObject({ ok: false, message: expect.stringContaining('is installed') })
    expect(signatures()).toEqual([])
  })

  it('says that the copy stays ad hoc when no identity is named', () => {
    expect(signTrialCopy(fake().deps, APP, undefined)).toMatchObject({ message: expect.stringContaining('is not set') })
  })

  it('signs nothing that is not an application', () => {
    const { deps, signatures } = fake({ real: '/build/essai' })
    expect(signTrialCopy(deps, APP, IDENTITY)).toMatchObject({ ok: false, message: expect.stringContaining('not an application') })
    expect(signatures()).toEqual([])
  })

  it('signs nothing when the identifier cannot be read, whatever the command printed', () => {
    const { deps, signatures } = fake({ plutilStatus: 1 })
    expect(signTrialCopy(deps, APP, IDENTITY).ok).toBe(false)
    expect(signatures()).toEqual([])
  })

  it('takes every fuse trial copy', () => {
    for (const name of [...TRIAL_FUSES, CASTLABS_SET]) {
      const trial = fuseTrial('/build', name)
      expect(trialAppProblem(`/build/${trial?.productName}.app`, trial?.appId ?? '')).toBeNull()
      // The name package-drm.mjs writes inside app.asar is dataName.
      const { deps } = fake({ asar: asarWith({ productName: trial?.dataName }) })
      expect(trialNameProblem(APP, deps)).toBeNull()
    }
  })

  it.each(['Lucium Essai', 'Lucium essai castlabs-set', 'Lucium Essai 1.1.30'])('takes a copy named %s inside', (productName) => {
    expect(signTrialCopy(fake({ asar: asarWith({ productName }) }).deps, APP, IDENTITY).ok).toBe(true)
  })

  it.each([
    // The installed Lucium: « Lucium Safe Storage ». Electron trims the name, so a space around it changes nothing.
    { productName: 'Lucium' },
    { productName: 'Lucium ' },
    { productName: 'lucium' },
    { productName: 'Lucium Essai ' },
    { productName: 'Lucium Essaim' },
    { productName: 'Not Lucium Essai' },
    { productName: 'lucium-essai-a b' },
    { productName: 'Something else' },
    { productName: ['Lucium Essai'] },
    // Without a productName Electron takes `name`.
    { name: 'Lucium Essai' },
    {}
  ])('signs nothing whose package.json is %j', (pkg) => {
    const { deps, signatures } = fake({ asar: asarWith(pkg) })
    expect(signTrialCopy(deps, APP, IDENTITY).ok).toBe(false)
    expect(signatures()).toEqual([])
  })

  it.each<[string, Fake]>([
    ['app.asar is not an archive', { asar: Buffer.from('not an archive, only some text') }],
    ['package.json is left outside the archive', { asar: asarWith({ productName: 'Lucium Essai' }, { unpacked: true }) }],
    ['package.json is a link', { asar: asarWith({ productName: 'Lucium Essai' }, { link: 'other.json' }) }]
  ])('signs nothing when %s', (_what, options) => {
    const { deps, signatures } = fake(options)
    expect(signTrialCopy(deps, APP, IDENTITY).ok).toBe(false)
    expect(signatures()).toEqual([])
  })

  it('signs nothing without an app.asar', () => {
    const { deps, signatures } = fake()
    deps.read = () => {
      throw new Error('ENOENT')
    }
    expect(signTrialCopy(deps, APP, IDENTITY)).toMatchObject({ ok: false, message: expect.stringContaining('cannot be read') })
    expect(signatures()).toEqual([])
  })

  it('says which application is missing', () => {
    const { deps, calls } = fake()
    deps.realpath = () => {
      throw new Error('ENOENT')
    }
    expect(signTrialCopy(deps, APP, IDENTITY)).toEqual({ ok: false, message: `no application at ${APP} (ENOENT)` })
    expect(calls).toEqual([])
  })

  it.each<[string, Fake]>([
    ['codesign fails', { signStatus: 1 }],
    ['the signature cannot be read back', { detailsStatus: 1 }],
    ['the requirement cannot be read back, whatever codesign printed', { shownStatus: 1 }],
    ['the signature does not verify', { verifyStatus: 1 }],
    ['there is no team identifier', { team: 'not set' }],
    ['the requirement is still a hash of the code', { requirement: '# designated => cdhash H"00"' }],
    ['there is no requirement', { requirement: '' }]
  ])('fails when %s', (_what, options) => {
    expect(signTrialCopy(fake(options).deps, APP, IDENTITY).ok).toBe(false)
  })

  it('reads a requirement that codesign writes as a comment', () => {
    expect(signTrialCopy(fake({ requirement: `# ${REQUIREMENT}` }).deps, APP, IDENTITY)).toMatchObject({ requirement: REQUIREMENT })
    expect(trialSignatureProblem('TeamIdentifier=TEAM012345', REQUIREMENT)).toBeNull()
  })
})
