// One command for the maintainer, from a green Smoke (macOS) run to the test channel (scripts/release-test-channel.mjs, docs/community/release-process.md):
// the green run checked on the very commit, the build, its checks, the disk image, the signed tag, the draft Release, the publication on "test". It
// never touches the stable channel, and it replaces no check: every step is the script a release already runs, and the first that fails stops it.
// The maintainer alone starts it (AGENTS.md §7): it refuses a run without a terminal, in a workflow or from a coding assistant.
//
// Not part of the application (nothing in it imports this file). It imports nothing but Node's modules and takes its effects and the conditions of a
// publication (release-gate.ts) from the script: the tests give fake ones, and nothing real is ever run by them.
import type * as ReleaseGate from './release-gate'

export const UPDATE_FEED = 'https://lucium.app/updates/darwin-arm64/feed.json'
export const TEST_FEED = 'https://test.lucium.app/updates/darwin-arm64/feed.json'
export const SMOKE_WORKFLOW = 'smoke-macos.yml'
const SMOKE_NAME = 'Smoke (macOS)'

/** What the Mac of the maintainer names: names and paths, never a secret. The environment variable comes before the file. */
export const CONFIG_KEYS = {
  signIdentity: 'LUCIUM_SIGN_IDENTITY',
  notaryProfile: 'LUCIUM_NOTARY_PROFILE',
  keychainProfile: 'LUCIUM_KEYCHAIN_PROFILE',
  appProfile: 'LUCIUM_APP_PROFILE',
  publishSshKey: 'LUCIUM_PUBLISH_SSH_KEY',
  evsBin: 'LUCIUM_EVS_BIN'
} as const
type ConfigKey = keyof typeof CONFIG_KEYS
export type ReleaseConfig = Record<ConfigKey, string>
const REQUIRED: readonly ConfigKey[] = ['signIdentity', 'notaryProfile', 'keychainProfile']
export const CONFIG_FILE = '.config/lucium/release.json'

export interface Done {
  status: number | null
  stdout: string
  stderr: string
}

export interface ReleaseTestDeps {
  say: (line: string) => void
  /** Runs a program without a shell, in the repository. `capture`: its output is returned; otherwise it is shown as it comes and may ask for input. */
  run: (program: string, args: readonly string[], options?: { capture?: boolean; env?: Record<string, string> }) => Done
  exists: (path: string) => boolean
  readText: (path: string) => string
  remove: (path: string) => void
  weigh: (path: string) => { sha256: string; size: number }
  /** The bytes of one file of a zip archive; throws when it cannot be read. */
  archived: (archive: string, entry: string) => { includes: (text: string) => boolean }
  ask: (question: string) => Promise<string>
  sleep: (ms: number) => Promise<void>
  env: Readonly<Record<string, string | undefined>>
  interactive: boolean
  home: string
  gate: typeof ReleaseGate
}

export interface ReleaseTestOptions {
  dryRun: boolean
  rebuild: boolean
  /** The Smoke (macOS) run to rest on; null: the last finished run of the commit. */
  run: string | null
}

export function parseReleaseTestArgs(argv: readonly string[]): { ok: true; options: ReleaseTestOptions } | { ok: false; problem: string } {
  const options: ReleaseTestOptions = { dryRun: false, rebuild: false, run: null }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--rebuild') options.rebuild = true
    else if (arg === '--run') {
      const id = argv[++i]
      if (id === undefined || !/^\d+$/.test(id)) return { ok: false, problem: '--run takes the number of a Smoke (macOS) run' }
      options.run = id
    } else return { ok: false, problem: `unknown option "${arg}" (--dry-run, --rebuild, --run <id>)` }
  }
  return { ok: true, options }
}

class Stop extends Error {}
const stop: (message: string) => never = (message) => {
  throw new Stop(message)
}

/** Why this is not the maintainer at their terminal, or null. A dry run reads and prints only: it needs no terminal, and is still refused to the others. */
export function whoProblem(deps: Pick<ReleaseTestDeps, 'env' | 'interactive'>, dryRun: boolean): string | null {
  for (const name of ['CI', 'GITHUB_ACTIONS', 'CLAUDECODE']) {
    if (deps.env[name]) return `${name} is set: the maintainer alone builds, signs and publishes (AGENTS.md §7), in their own terminal`
  }
  if (!dryRun && !deps.interactive) return 'no terminal: this asks for confirmations, and the maintainer alone answers them'
  return null
}

export function readConfig(deps: Pick<ReleaseTestDeps, 'env' | 'home' | 'exists' | 'readText'>): ReleaseConfig {
  const file = `${deps.home}/${CONFIG_FILE}`
  let data: Record<string, unknown> = {}
  if (deps.exists(file)) {
    let parsed: unknown
    try {
      parsed = JSON.parse(deps.readText(file))
    } catch (error) {
      stop(`${file} is not JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) stop(`${file} is not a JSON object`)
    data = parsed as Record<string, unknown>
    const unknown = Object.keys(data).filter((key) => !Object.hasOwn(CONFIG_KEYS, key))
    if (unknown.length > 0) stop(`${file}: unknown key(s) ${unknown.join(', ')} (known: ${Object.keys(CONFIG_KEYS).join(', ')})`)
  }
  const config = {} as ReleaseConfig
  for (const [key, variable] of Object.entries(CONFIG_KEYS) as [ConfigKey, string][]) {
    const written = data[key]
    if (written !== undefined && typeof written !== 'string') stop(`${file}: "${key}" is not a text`)
    const value = deps.env[variable] || (written as string | undefined) || ''
    config[key] = value.startsWith('~/') ? `${deps.home}/${value.slice(2)}` : value
  }
  const missing = REQUIRED.filter((key) => config[key] === '')
  if (missing.length > 0) stop(`missing: ${missing.map((key) => `${key} (or ${CONFIG_KEYS[key]})`).join(', ')}. Write them in ${file}: names and paths only, never a secret`)
  if (config.evsBin === '') config.evsBin = `${deps.home}/Library/Application Support/lucium-drm-tools/evs-venv/bin`
  return config
}

export interface SmokeRun {
  id: string
  url: string
  suites: number
  checks: number
  passedAlone: string[]
  notRun: string[]
}

/** The run a release rests on: the last finished run of the commit, which must be green (a later red run is not skipped to reach an older green one). */
export function pickRun(listed: ReadonlyArray<{ databaseId: number; status: string; conclusion: string; headSha: string; createdAt: string }>, commit: string): { id: string } | { problem: string } {
  const finished = listed
    .filter((run) => run.headSha === commit && run.status === 'completed' && !['cancelled', 'skipped'].includes(run.conclusion))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const last = finished[0]
  if (!last) return { problem: `no finished ${SMOKE_NAME} run on ${commit.slice(0, 12)}: start one (Actions tab > ${SMOKE_NAME} > Run workflow) or wait for the night` }
  if (last.conclusion !== 'success') return { problem: `the last ${SMOKE_NAME} run of ${commit.slice(0, 12)} (${last.databaseId}) ended "${last.conclusion}". Read it; to rest on another green run of this commit, name it with --run <id>` }
  return { id: String(last.databaseId) }
}

/** What summary.json (scripts/smoke-shards.mjs --gate, artifact `engine-run`) must show for `commit`. */
export function readSummary(text: string, commit: string): Omit<SmokeRun, 'id' | 'url'> {
  const data = JSON.parse(text) as Record<string, unknown>
  const list = (key: string): string[] => {
    const value = data[key]
    if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) stop(`summary.json: "${key}" is not a list`)
    return value as string[]
  }
  if (data['commit'] !== commit) stop(`summary.json is the one of ${String(data['commit']).slice(0, 12)}, not of ${commit.slice(0, 12)}`)
  const left = [...list('problems'), ...list('unexpected')]
  if (left.length > 0) stop(`summary.json shows what did not pass or did not run: ${left.join('; ')}`)
  const suites = data['suites']
  const checks = data['checks']
  if (typeof suites !== 'number' || suites < 1 || typeof checks !== 'number' || checks < 1) stop('summary.json shows no suite or no check')
  return { suites: suites as number, checks: checks as number, passedAlone: list('passedAlone'), notRun: list('notRun') }
}

/** The reason written in the journal of the publications for `--no-engine-run`: which run, and what it does not show. */
export const engineReason = (run: SmokeRun, commit: string): string =>
  `${SMOKE_NAME} run ${run.id} green on ${commit.slice(0, 12)} (${run.url}): ${run.suites} suites, ${run.checks} checks` +
  `; passed only when run again alone: ${run.passedAlone.join(', ') || 'none'}; not run on the runner: ${run.notRun.join(', ') || 'none'}` +
  '; comparison with the reference of the Mac informational there; pnpm test:engine:release not run on this Mac'

/** The two lines of sums the annotation of the tag carries, as `shasum -a 256` wrote them beside the files. */
function sumLines(deps: ReleaseTestDeps, version: string): string[] {
  return ['dmg', 'zip'].map((kind) => {
    const name = `Lucium-${version}-arm64.${kind}`
    const file = `dist-drm/${name}`
    if (!deps.exists(file) || !deps.exists(`${file}.sha256`)) stop(`${file} or its .sha256 is not there`)
    const line = deps.readText(`${file}.sha256`).trim()
    if (line !== `${deps.weigh(file).sha256}  ${name}`) stop(`${file}.sha256 is not the sum of ${name}`)
    return line
  })
}

/**
 * Why dist-drm/ does not hold the clean build of `commit` that follows the two feeds, or null. Asked of a build that is kept AND of one just made: HEAD can
 * move while a build runs, and a build made by hand on the same commit may carry no feed, so that the copies that install it would never be updated again.
 */
export function buildProblem(deps: ReleaseTestDeps, version: string, commit: string): string | null {
  const archive = `dist-drm/Lucium-${version}-arm64.zip`
  const file = `dist-drm/${deps.gate.buildRecordNameOf(version)}`
  for (const path of [archive, file, 'dist-drm/mac-arm64/Lucium.app']) if (!deps.exists(path)) return `${path} is not there`
  const read = deps.gate.readBuildRecord(deps.readText(file))
  if ('problem' in read) return `${file}: ${read.problem}`
  if (read.record.commit !== commit) return `${file}: the build is of ${read.record.commit.slice(0, 12)}, the green run is of ${commit.slice(0, 12)}`
  const problems = deps.gate.buildRecordProblems(read.record, { version, archive: { name: `Lucium-${version}-arm64.zip`, ...deps.weigh(archive) } })
  if (problems.length > 0) return `${file}: ${problems.join('; ')}`
  // The addresses are text in app.asar, which is not compressed (scripts/build-drm-release.sh looks for them the same way).
  try {
    const asar = deps.archived(archive, 'Lucium.app/Contents/Resources/app.asar')
    const missing = [UPDATE_FEED, TEST_FEED].filter((feed) => !asar.includes(feed))
    return missing.length === 0 ? null : `${archive} was built without the update feed(s) ${missing.join(', ')}`
  } catch (error) {
    return `${archive}: app.asar cannot be read: ${error instanceof Error ? error.message : String(error)}`
  }
}

export type ReleaseTestResult = { ok: true } | { ok: false; problem: string }

export async function releaseToTest(options: ReleaseTestOptions, deps: ReleaseTestDeps): Promise<ReleaseTestResult> {
  try {
    await steps(options, deps)
    return { ok: true }
  } catch (error) {
    return { ok: false, problem: error instanceof Error ? error.message : String(error) }
  }
}

async function steps(options: ReleaseTestOptions, deps: ReleaseTestDeps): Promise<void> {
  const who = whoProblem(deps, options.dryRun)
  if (who) stop(who)

  /** A command that only reads: its output, or the run stops. */
  const read = (program: string, args: readonly string[]): string => {
    const done = deps.run(program, args, { capture: true })
    if (done.status !== 0) stop(`${program} ${args.join(' ')} failed: ${done.stderr.trim() || `exit code ${done.status}`}`)
    return done.stdout.trim()
  }
  /** A command that changes something: only printed by a dry run. */
  const act = (program: string, args: readonly string[], env?: Record<string, string>): void => {
    if (options.dryRun) return deps.say(`[dry run] ${program} ${args.map((arg) => (/[\s"]/.test(arg) ? JSON.stringify(arg) : arg)).join(' ')}`)
    deps.say(`\n── ${program} ${args.join(' ')}`)
    const done = deps.run(program, args, env ? { env } : {})
    if (done.status !== 0) stop(`${program} ${args[0] ?? ''} ended with ${done.status === null ? 'no exit code' : `code ${done.status}`}`)
  }
  const confirm = async (expected: string, question: string): Promise<void> => {
    if (options.dryRun) return deps.say(`[dry run] would ask: ${question}`)
    if ((await deps.ask(`\n${question}\nType "${expected}" to go on: `)).trim() !== expected) stop('not confirmed: nothing more is done')
  }

  const config = readConfig(deps)
  // publish-update.mjs looks for the key only once the tag is pushed (never in its dry run): it is looked for here, and never opened.
  const sshKey = config.publishSshKey.trim() || `${deps.home}/.ssh/id_ed25519`
  if (!deps.exists(sshKey)) stop(`the SSH key ${sshKey} does not exist ("publishSshKey" or LUCIUM_PUBLISH_SSH_KEY): the publication would stop after the tag is pushed`)

  // ── The commit: main, as GitHub has it, with nothing of its own.
  if (read('git', ['branch', '--show-current']) !== 'main') stop('not on main: a version is tagged on a commit of main')
  act('git', ['pull', '--ff-only'])
  if (read('git', ['status', '--porcelain']) !== '') stop('the working tree is not clean (git status)')
  const commit = read('git', ['rev-parse', 'HEAD'])
  const remoteMain = read('git', ['ls-remote', 'origin', 'refs/heads/main']).split(/\s/)[0]
  if (remoteMain !== commit) stop(`HEAD (${commit.slice(0, 12)}) is not main on origin (${remoteMain?.slice(0, 12)})`)
  // Read once main is pulled: the Mac is often still at the version before, whose tag exists.
  const version = (JSON.parse(deps.readText('package.json')) as { version?: unknown }).version
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) stop(`package.json: "${String(version)}" is not a version X.Y.Z`)
  const v = version as string
  const tag = `v${v}`
  for (const file of ['CHANGELOG.md', 'CHANGELOG.fr.md']) {
    const problem = deps.gate.changelogHeadingProblem(deps.readText(file), v, file)
    if (problem) stop(problem)
  }

  // ── The engine checks: a green Smoke (macOS) run of this very commit, and what its report says.
  let id = options.run
  if (id === null) {
    const listed = JSON.parse(read('gh', ['run', 'list', '--workflow', SMOKE_WORKFLOW, '--commit', commit, '--limit', '50', '--json', 'databaseId,status,conclusion,headSha,createdAt']))
    const picked = pickRun(listed, commit)
    if ('problem' in picked) stop(picked.problem)
    id = (picked as { id: string }).id
  }
  const view = JSON.parse(read('gh', ['run', 'view', id as string, '--json', 'workflowName,status,conclusion,headSha,url'])) as Record<string, string>
  if (view['workflowName'] !== SMOKE_NAME) stop(`run ${id} is a run of "${view['workflowName']}", not of ${SMOKE_NAME}`)
  if (view['status'] !== 'completed' || view['conclusion'] !== 'success' || view['headSha'] !== commit) {
    stop(`run ${id} is not green on this commit (${view['status']} ${view['conclusion']} ${String(view['headSha']).slice(0, 12)}, HEAD is ${commit.slice(0, 12)})`)
  }
  let run: SmokeRun = { id: id as string, url: view['url'] ?? '', suites: 0, checks: 0, passedAlone: [], notRun: [] }
  if (!options.dryRun) {
    const folder = `out-engine/github-run-${id}`
    deps.remove(folder)
    read('gh', ['run', 'download', id as string, '--name', 'engine-run', '--dir', folder])
    if (!deps.exists(`${folder}/summary.json`)) stop(`run ${id} left no summary.json in its artifact "engine-run" (kept 7 days): start a new run`)
    run = { ...run, ...readSummary(deps.readText(`${folder}/summary.json`), commit) }
  }
  deps.say(`\n${SMOKE_NAME} run ${id} is green on ${commit.slice(0, 12)}: ${run.url}`)
  if (run.passedAlone.length > 0) deps.say(`⚠️  passed only when run again alone: ${run.passedAlone.join(', ')}`)
  if (run.notRun.length > 0) deps.say(`⚠️  NOT judged by any run, the runner cannot show them: ${run.notRun.join(', ')} (LUCIUM_SMOKE_ONLY=<suite> on this Mac judges one)`)
  const reason = engineReason(run, commit)

  // ── The tag of an earlier attempt: it is never moved nor deleted here, and nothing it names is built again.
  const tagged = deps.run('git', ['rev-parse', '-q', '--verify', `refs/tags/${tag}`], { capture: true }).status === 0
  const remoteTag = read('git', ['ls-remote', 'origin', `refs/tags/${tag}`]).split(/\s/)[0] ?? ''
  if (!tagged && remoteTag !== '') stop(`${tag} is on origin and not here: git fetch origin tag ${tag}, then look at it`)
  if (tagged && read('git', ['rev-parse', `${tag}^{commit}`]) !== commit) stop(`${tag} names another commit than HEAD: a version is not tagged twice`)
  if (tagged && remoteTag !== '' && read('git', ['rev-parse', `refs/tags/${tag}`]) !== remoteTag) stop(`${tag} on origin is not the tag of this Mac`)

  // ── The build, its checks, the disk image.
  const notKept = options.rebuild ? '--rebuild was asked' : buildProblem(deps, v, commit)
  const kept = notKept === null
  if (tagged && !kept) stop(`${tag} exists and dist-drm/ does not hold the build it describes (${notKept}): its annotation carries the sums of that build, which is not made again`)
  if (!kept && deps.exists(`dist-drm/Lucium-${v}-arm64.zip`)) deps.say(`Not keeping the build in dist-drm/: ${notKept}`)
  /** HEAD can move under a run that lasts hours (a pull, another session, another branch): what follows is said to be of `commit`, so it must still be. */
  const sameCommit = (): void => {
    const head = read('git', ['rev-parse', 'HEAD'])
    if (head !== commit) stop(`HEAD moved from ${commit.slice(0, 12)} to ${head.slice(0, 12)} during the run: nothing more is done`)
    if (read('git', ['status', '--porcelain']) !== '') stop('the working tree is not clean any more (git status): nothing more is done')
  }
  /** The build in dist-drm/ is the clean one of the commit of the green run, with both feeds; a dry run built nothing to look at. */
  const sameBuild = (): void => {
    if (options.dryRun) return
    sameCommit()
    const problem = buildProblem(deps, v, commit)
    if (problem) stop(problem)
  }
  if (!options.dryRun && deps.run('pgrep', ['-f', '/Applications/Lucium.app/Contents/MacOS'], { capture: true }).status === 0) stop('quit Lucium (⌘Q), then start again')
  const buildEnv = {
    LUCIUM_SIGN_IDENTITY: config.signIdentity,
    LUCIUM_NOTARY_PROFILE: config.notaryProfile,
    LUCIUM_KEYCHAIN_PROFILE: config.keychainProfile,
    // Passkeys: optional, and empty is the same as unset to package-drm.mjs.
    LUCIUM_APP_PROFILE: config.appProfile,
    // package-drm.mjs and build-drm-release.sh find evs-vmp by this variable, not by the PATH.
    LUCIUM_EVS_BIN: config.evsBin,
    PATH: `${config.evsBin}:${deps.env['PATH'] ?? ''}`
  }
  if (kept) deps.say(`\nKeeping the build of ${commit.slice(0, 12)} already in dist-drm/ (--rebuild makes it again)`)
  else {
    act('evs-account', ['refresh'], buildEnv)
    act('pnpm', ['install', '--frozen-lockfile'])
    act('scripts/build-drm-release.sh', ['--notarize', '--no-install', '--update-feed', UPDATE_FEED, '--test-feed', TEST_FEED], buildEnv)
  }
  sameBuild()
  act('pnpm', ['verify:app', 'dist-drm/mac-arm64/Lucium.app'])
  const dmg = `dist-drm/Lucium-${v}-arm64.dmg`
  if (kept && deps.exists(dmg) && deps.exists(`${dmg}.sha256`)) deps.say('Keeping the disk image already in dist-drm/')
  else if (tagged) stop(`${tag} exists and ${dmg} is gone: its sum is in the tag, and the image is not made again`)
  else act('node', ['scripts/make-dmg.mjs'], buildEnv)

  // ── The conditions of the publication, read before anything leaves this Mac: a tag is not pushed for a publication that would be refused.
  const publishEnv = { LUCIUM_PUBLISH_SSH_KEY: sshKey }
  const publish = ['scripts/publish-update.mjs', '--channel', 'test', '--no-engine-run', reason]
  act('node', [...publish, '--dry-run'], publishEnv)

  // ── What no script can try, then the tag.
  deps.say(
    `\nTry dist-drm/Lucium-${v}-arm64.dmg now, on a clean Mac or account (docs/community/release-process.md, step 10): first launch without warning, a page,` +
      '\nthe Settings, Netflix plays 30 s, Touch ID unlocks the vault, a local HTML file and a PDF, quit, default browser, the extensions of the list.' +
      '\nStart the signed package once with --user-data-dir on a new folder: a window must open.'
  )
  const sums = options.dryRun ? [] : sumLines(deps, v)
  /** After a question, which can wait for hours: the commit, the build and the files tried are still those. */
  const unchanged = (): void => {
    if (options.dryRun) return
    sameBuild()
    if (sumLines(deps, v).join('\n') !== sums.join('\n')) stop('the files of dist-drm/ changed during the run: they are not the ones that were checked')
  }
  /** The tag names the commit of the green run, whatever HEAD is. */
  const tagNamesCommit = (): void => {
    if (options.dryRun) return
    const named = read('git', ['rev-parse', `${tag}^{commit}`])
    if (named !== commit) stop(`${tag} names ${named.slice(0, 12)}, not ${commit.slice(0, 12)}: it is not pushed`)
  }
  if (!tagged) {
    await confirm(tag, `Everything above passed. Tag ${commit.slice(0, 12)} as ${tag} (signed) and push the tag?`)
    unchanged()
    act('git', ['tag', '-s', tag, commit, '-m', tag, '-m', sums.join('\n')])
  }
  if (!options.dryRun) {
    const annotation = read('git', ['cat-file', '-p', `refs/tags/${tag}`])
    if (!/-----BEGIN (SSH|PGP) SIGNATURE-----/.test(annotation)) stop(`${tag} is not a signed tag`)
    for (const line of sums) if (!annotation.split('\n').includes(line)) stop(`the annotation of ${tag} does not hold the line "${line}"`)
    if (deps.run('git', ['tag', '-v', tag], { capture: true }).status !== 0) deps.say(`⚠️  git tag -v ${tag} could not verify the signature on this Mac (gpg.ssh.allowedSignersFile?): read what GitHub says on the draft`)
  }
  if (tagged && remoteTag !== '') deps.say(`${tag} is already on origin`)
  else {
    if (tagged) await confirm(tag, `${tag} exists on this Mac only. Push it?`)
    unchanged()
    tagNamesCommit()
    act('git', ['push', 'origin', tag])
  }

  // ── The draft Release, which reads the sums back from the tag.
  if (options.dryRun) deps.say('[dry run] would wait for the Release workflow of the tag, then read the draft and compare its two sums')
  else {
    let releaseRun = ''
    for (let attempt = 0; attempt < 30 && releaseRun === ''; attempt++) {
      if (attempt > 0) await deps.sleep(10_000)
      const listed = JSON.parse(read('gh', ['run', 'list', '--workflow', 'release.yml', '--commit', commit, '--event', 'push', '--limit', '10', '--json', 'databaseId,headBranch'])) as Array<{ databaseId: number; headBranch: string }>
      releaseRun = String(listed.find((entry) => entry.headBranch === tag)?.databaseId ?? '')
    }
    if (releaseRun === '') stop(`the Release workflow of ${tag} did not start within 5 minutes: look at the Actions tab, then start again`)
    act('gh', ['run', 'watch', releaseRun, '--exit-status'])
    const draft = JSON.parse(read('gh', ['release', 'view', tag, '--json', 'body,url'])) as { body: string; url: string }
    for (const line of sums) if (!draft.body.includes(line)) stop(`the notes of the Release do not hold the sum "${line}": ${draft.url}`)
    deps.say(`\nThe draft Release holds the two sums: ${draft.url}`)
  }

  // ── The test channel.
  // A run started again after the tag was pushed asks nothing else before this: the trial by hand is named here too.
  await confirm('publish', `Have you tried dist-drm/Lucium-${v}-arm64.dmg by hand (step 10: Netflix, Touch ID, local files)? If so, publish ${v} on the TEST channel now?`)
  unchanged()
  act('node', publish, publishEnv)
  deps.say(
    `\n${options.dryRun ? '[dry run] nothing was built, tagged or sent.' : `${v} is on the test channel.`} Left to you (steps 15 to 20 of docs/community/release-process.md): try the update on the test channel a day at least,` +
      '\nfill in the attestation, publish on stable, check the site, the download page, the cask, then publish the draft Release.' +
      '\nThis command wrote no out-engine/release-run.json for this commit, which the publication on stable (step 16) reads: run pnpm test:engine:release on it' +
      '\nfirst, or pass --no-engine-run "<reason>".'
  )
}
