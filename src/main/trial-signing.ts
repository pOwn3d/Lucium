// The signature of a local trial copy with an « Apple Development » identity (`node scripts/sign-trial-copy.mjs`, docs/essai-trousseau.md). Not part
// of the application (nothing in it imports this file); the script reads it with Node's own TypeScript, like make-dmg.ts.
//
// Why: the keychain files an ad hoc application under the hash of its code (`cdhash:`), so every new build of a trial copy is a stranger to it and
// asks again. An identifier-based requirement does not change that, and neither does a self-signed certificate: securityd gives a `teamid:` to code
// signed by an identity of Apple only (ClientIdentification::partitionIdForProcess, apple-oss-distributions/Security). An « Apple Development »
// certificate is such an identity and is not the one Lucium is distributed with.

/** The environment variable that holds the name of the identity. A name, never a secret: the private key stays in the keychain. */
export const TRIAL_IDENTITY_VAR = 'LUCIUM_TRIAL_SIGN_IDENTITY'

/** The whole name, as `security` prints it: codesign also takes a part of a name, which could match the identity of the distribution. */
const DEVELOPMENT_IDENTITY = /^Apple Development: [^"\n]+ \([A-Z0-9]{10}\)$/

/** The identifiers of the trial copies: « Lucium Essai » and the fuse trials (drm-fuse-trial.ts). Never the one of an application that is installed. */
const TRIAL_APP_ID = /^app\.lucium\.(essai|browser\.drm\.trial\.[a-z0-9-]+)$/

/**
 * The names a trial copy may carry inside app.asar: « Lucium Essai … » (built by hand) and « lucium-essai-… » (the fuse trials). app.name, hence the
 * keychain entry « <name> Safe Storage » and the data folder, is the productName of that package.json, whatever the .app and its identifier say. An
 * allow list: « Lucium », the name of the installed application, or a name nobody thought of, is never signed.
 */
const TRIAL_PRODUCT_NAME = /^(Lucium [Ee]ssai( [A-Za-z0-9.-]+)*|lucium-essai(-[a-z0-9]+)+)$/

export type Ran = { status: number | null; stdout: string; stderr: string }
export type TrialSignDeps = {
  run: (command: string, args: string[]) => Ran
  /** The path with its links followed; throws when there is nothing there. */
  realpath: (path: string) => string
  /** The bytes of a file; throws when it cannot be read. */
  read: (path: string) => Buffer
}
export type TrialSignResult = { ok: true; app: string; requirement: string } | { ok: false; message: string }

export function trialIdentityProblem(identity: string | undefined): string | null {
  if (!identity) {
    return `${TRIAL_IDENTITY_VAR} is not set: the copy stays signed ad hoc, and the keychain will ask again after every build (docs/essai-trousseau.md)`
  }
  if (!DEVELOPMENT_IDENTITY.test(identity)) {
    return `${TRIAL_IDENTITY_VAR} must be the whole name of an « Apple Development: … (XXXXXXXXXX) » identity: a trial copy is never signed with another kind`
  }
  return null
}

/** `app` is the real path: a link never leads the signature into /Applications. */
export function trialAppProblem(app: string, bundleId: string): string | null {
  if (!app.endsWith('.app')) return `${app} is not an application`
  // Anywhere in the path: the Applications folder of the person counts as well as the one of the system.
  if (/\/applications\//i.test(app)) return `${app} is installed: a trial copy is signed where it was built, never in an Applications folder`
  if (!TRIAL_APP_ID.test(bundleId)) return `« ${bundleId} » is not the identifier of a trial copy (app.lucium.essai, or app.lucium.browser.drm.trial.…)`
  return null
}

/** The package.json packed in an asar archive (its header is a JSON tree after two pickle lengths); throws when it is not there to be read. */
export function packedPackageJson(asar: Buffer): unknown {
  const header: unknown = JSON.parse(asar.toString('utf8', 16, 16 + asar.readUInt32LE(12)))
  const entry = (header as { files?: Record<string, { offset?: unknown; size?: unknown; link?: unknown; unpacked?: unknown }> }).files?.['package.json']
  // A link or a file left outside the archive is read from somewhere else than these bytes.
  if (!entry || 'link' in entry || entry.unpacked || typeof entry.offset !== 'string' || typeof entry.size !== 'number') {
    throw new Error('no package.json packed in the archive')
  }
  const start = 8 + asar.readUInt32LE(4) + Number(entry.offset)
  return JSON.parse(asar.toString('utf8', start, start + entry.size))
}

/** The copy is judged on the name it will run under (Electron reads app.asar before any Resources/app folder): what cannot be read is refused. */
export function trialNameProblem(app: string, deps: Pick<TrialSignDeps, 'read'>): string | null {
  let name: unknown
  try {
    name = (packedPackageJson(deps.read(`${app}/Contents/Resources/app.asar`)) as { productName?: unknown }).productName
  } catch (error) {
    return `the name of ${app} cannot be read in Contents/Resources/app.asar (${error instanceof Error ? error.message : String(error)})`
  }
  if (typeof name !== 'string' || !TRIAL_PRODUCT_NAME.test(name)) {
    return `the productName inside app.asar is ${JSON.stringify(name) ?? 'absent'}, not the one of a trial copy: it would open the keychain entry of that name, the installed Lucium's for « Lucium ». Build with -c.extraMetadata.productName="Lucium Essai" (docs/essai-trousseau.md)`
  }
  return null
}

/** What the signature that was put says of itself: the team the keychain will file it under, and a requirement that survives the next build. */
export function trialSignatureProblem(details: string, requirement: string): string | null {
  if (!/^TeamIdentifier=[A-Z0-9]{10}$/m.test(details)) return 'the signature has no team identifier: the keychain would still ask after every build'
  if (!requirement.startsWith('designated => ') || requirement.includes('cdhash')) {
    return 'the designated requirement is missing or holds a hash of the code: it would change with every build'
  }
  return null
}

export function signTrialCopy(deps: TrialSignDeps, appArg: string | undefined, identity: string | undefined): TrialSignResult {
  if (!appArg) return { ok: false, message: 'usage: node scripts/sign-trial-copy.mjs <path to the trial .app>' }
  const identityProblem = trialIdentityProblem(identity)
  if (identityProblem || !identity) return { ok: false, message: identityProblem ?? '' }

  let app: string
  try {
    app = deps.realpath(appArg)
  } catch (error) {
    return { ok: false, message: `no application at ${appArg} (${error instanceof Error ? error.message : String(error)})` }
  }
  const read = deps.run('plutil', ['-extract', 'CFBundleIdentifier', 'raw', `${app}/Contents/Info.plist`])
  if (read.status !== 0) return { ok: false, message: `no identifier in ${app}/Contents/Info.plist` }
  const appProblem = trialAppProblem(app, read.stdout.trim()) ?? trialNameProblem(app, deps)
  if (appProblem) return { ok: false, message: appProblem }

  // --deep: the helpers of the copy get the same signature. No hardened runtime (as the ad hoc copy) and no timestamp (nothing is handed out).
  const signed = deps.run('codesign', ['--force', '--deep', '--timestamp=none', '--sign', identity, app])
  if (signed.status !== 0) return { ok: false, message: `codesign failed: ${signed.stderr.trim()}` }
  const verified = deps.run('codesign', ['--verify', '--deep', '--strict', app])
  if (verified.status !== 0) return { ok: false, message: `the signature does not verify: ${verified.stderr.trim()}` }

  const details = deps.run('codesign', ['-dv', app])
  const shown = deps.run('codesign', ['-d', '-r-', app])
  const requirement = shown.stdout.split('\n').find((line) => line.includes('designated => '))?.replace(/^# /, '') ?? ''
  if (details.status !== 0 || shown.status !== 0) return { ok: false, message: `the signature of ${app} cannot be read back` }
  const problem = trialSignatureProblem(details.stderr, requirement)
  if (problem) return { ok: false, message: problem }
  return { ok: true, app, requirement }
}
