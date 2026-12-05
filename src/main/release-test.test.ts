import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SSH_KEY } from './publish-update'
import * as gate from './release-gate'
import { engineReason, parseReleaseTestArgs, pickRun, readConfig, releaseToTest, TEST_FEED, UPDATE_FEED, type ReleaseTestDeps, type ReleaseTestOptions } from './release-test'

// Everything is a stand-in: no program is run, no file of this Mac is read.
const COMMIT = 'c'.repeat(40)
const OTHER = 'd'.repeat(40)
const V = '9.8.7'
const TAG = `v${V}`
const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
const DMG = `dist-drm/Lucium-${V}-arm64.dmg`
const ZIP = `dist-drm/Lucium-${V}-arm64.zip`
const RECORD = `dist-drm/Lucium-${V}-arm64.build.json`
const SUMS = [`${sha('dmg')}  Lucium-${V}-arm64.dmg`, `${sha('zip')}  Lucium-${V}-arm64.zip`]
const CONFIG = '/home/me/.config/lucium/release.json'

interface World {
  files: Map<string, string>
  ran: string[]
  said: string[]
  envs: Record<string, Record<string, string> | undefined>
  asked: string[]
  answers: string[]
  branch: string
  status: string
  remoteMain: string
  runs: Array<{ databaseId: number; status: string; conclusion: string; headSha: string; createdAt: string }>
  view: Record<string, string>
  summary: Record<string, unknown> | null
  localTag: boolean
  remoteTag: boolean
  tagCommit: string
  annotation: string | null
  releaseRuns: unknown[]
  draftBody: string
  lucium: boolean
  fail: string | null
  env: Record<string, string>
  interactive: boolean
  head: string
  /** The commit the next build is of (HEAD when null), and the feeds it carries. */
  buildsFrom: string | null
  buildsFeeds: string[]
  /** What happens while a question waits for its answer. */
  during: (question: string) => void
  /** What `git pull` brings. */
  pull: (w: World) => void
}

function world(change: Partial<World> = {}): World {
  const files = new Map<string, string>([
    [CONFIG, JSON.stringify({ signIdentity: 'Developer ID Application: X', notaryProfile: 'p', keychainProfile: '~/k.provisionprofile', publishSshKey: '~/key' })],
    ['package.json', JSON.stringify({ version: V })],
    ['CHANGELOG.md', `## [${V}] - 2026-12-03\n`],
    ['CHANGELOG.fr.md', `## [${V}] - 2026-12-03\n`],
    ['/home/me/key', '']
  ])
  return {
    files,
    ran: [],
    said: [],
    envs: {},
    asked: [],
    answers: [TAG, 'publish'],
    branch: 'main',
    status: '',
    remoteMain: COMMIT,
    runs: [{ databaseId: 42, status: 'completed', conclusion: 'success', headSha: COMMIT, createdAt: '2026-12-03T04:00:00Z' }],
    view: { workflowName: 'Smoke (macOS)', status: 'completed', conclusion: 'success', headSha: COMMIT, url: 'https://example/42' },
    summary: { commit: COMMIT, suites: 66, checks: 5000, problems: [], unexpected: [], passedAlone: ['usage'], notRun: ['sec1-late'] },
    localTag: false,
    remoteTag: false,
    tagCommit: COMMIT,
    annotation: null,
    releaseRuns: [{ databaseId: 77, headBranch: TAG }],
    draftBody: SUMS.join('\n'),
    lucium: false,
    fail: null,
    env: { PATH: '/bin' },
    interactive: true,
    head: COMMIT,
    buildsFrom: null,
    buildsFeeds: [UPDATE_FEED, TEST_FEED],
    during: () => {},
    pull: () => {},
    ...change
  }
}

/** What the build and make-dmg leave in dist-drm/. */
function built(w: World, commit = COMMIT, feeds = [UPDATE_FEED, TEST_FEED]): void {
  w.files.set(`${ZIP}!asar`, feeds.join('\n'))
  w.files.set('dist-drm/mac-arm64/Lucium.app', '')
  w.files.set(ZIP, 'zip')
  w.files.set(`${ZIP}.sha256`, `${SUMS[1]}\n`)
  w.files.set(RECORD, JSON.stringify({ version: V, commit, clean: true, builtAt: '2026-12-03T10:00:00.000Z', archive: { name: `Lucium-${V}-arm64.zip`, sha256: sha('zip'), size: 3 } }))
}
function imaged(w: World): void {
  w.files.set(DMG, 'dmg')
  w.files.set(`${DMG}.sha256`, `${SUMS[0]}\n`)
}

function deps(w: World): ReleaseTestDeps {
  const ok = (stdout = ''): { status: number; stdout: string; stderr: string } => ({ status: 0, stdout, stderr: '' })
  const no = { status: 1, stdout: '', stderr: 'no' }
  return {
    gate,
    home: '/home/me',
    env: w.env,
    interactive: w.interactive,
    say: (line) => w.said.push(line),
    sleep: async () => {},
    archived: (archive) => {
      const asar = w.files.get(`${archive}!asar`)
      if (asar === undefined) throw new Error('unzip: no such file')
      return asar
    },
    ask: async (question) => {
      w.asked.push(question)
      w.during(question)
      return w.answers.shift() ?? ''
    },
    exists: (path) => w.files.has(path),
    readText: (path) => w.files.get(path) ?? '',
    remove: (path) => void w.files.delete(`${path}/summary.json`),
    weigh: (path) => ({ sha256: sha(w.files.get(path) ?? ''), size: (w.files.get(path) ?? '').length }),
    run: (program, args, options) => {
      const line = `${program} ${args.join(' ')}`
      w.ran.push(line)
      w.envs[line] = options?.env
      if (w.fail && line.startsWith(w.fail)) return no
      if (line === 'git pull --ff-only') w.pull(w)
      if (line === 'git branch --show-current') return ok(w.branch)
      if (line === 'git status --porcelain') return ok(w.status)
      if (line === 'git rev-parse HEAD') return ok(w.head)
      if (line === 'git ls-remote origin refs/heads/main') return ok(`${w.remoteMain}\trefs/heads/main`)
      if (line === `git ls-remote origin refs/tags/${TAG}`) return ok(w.remoteTag ? `${'e'.repeat(40)}\trefs/tags/${TAG}` : '')
      if (line === `git rev-parse -q --verify refs/tags/${TAG}`) return w.localTag ? ok() : no
      if (line === `git rev-parse ${TAG}^{commit}`) return ok(w.tagCommit)
      if (line === `git rev-parse refs/tags/${TAG}`) return ok('e'.repeat(40))
      if (line === `git cat-file -p refs/tags/${TAG}`) return ok(w.annotation ?? `tag ${TAG}\n\n${TAG}\n\n${SUMS.join('\n')}\n-----BEGIN SSH SIGNATURE-----\n`)
      if (line.startsWith('gh run list --workflow smoke-macos.yml')) return ok(JSON.stringify(w.runs))
      if (line.startsWith('gh run view')) return ok(JSON.stringify(w.view))
      if (line.startsWith('gh run download')) {
        if (w.summary) w.files.set(`${args[args.length - 1]}/summary.json`, JSON.stringify(w.summary))
        return ok()
      }
      if (line.startsWith('gh run list --workflow release.yml')) return ok(JSON.stringify(w.releaseRuns))
      if (line.startsWith('gh release view')) return ok(JSON.stringify({ body: w.draftBody, url: 'https://example/draft' }))
      if (program === 'pgrep') return w.lucium ? ok('123') : no
      if (program === 'scripts/build-drm-release.sh') built(w, w.buildsFrom ?? w.head, w.buildsFeeds)
      if (line === 'node scripts/make-dmg.mjs') imaged(w)
      return ok()
    }
  }
}

const OPTIONS: ReleaseTestOptions = { dryRun: false, rebuild: false, run: null }
const go = (w: World, options: Partial<ReleaseTestOptions> = {}): ReturnType<typeof releaseToTest> => releaseToTest({ ...OPTIONS, ...options }, deps(w))
const CHANGES = /^(git pull|git tag -|git push|evs-account|pnpm|scripts\/build|node |gh run download|gh run watch)/
const published = (w: World): boolean => w.ran.some((line) => line.startsWith('node scripts/publish-update.mjs') && !line.endsWith('--dry-run'))
const refused = async (w: World, why: RegExp, options: Partial<ReleaseTestOptions> = {}): Promise<void> => {
  const result = await go(w, options)
  expect(result.ok ? 'done' : result.problem).toMatch(why)
  expect(published(w)).toBe(false)
}
const order = (w: World, ...starts: string[]): void => {
  const at = starts.map((start) => w.ran.findIndex((line) => line.startsWith(start)))
  expect(at.every((index) => index >= 0), `${starts.join(' | ')}\n${w.ran.join('\n')}`).toBe(true)
  expect([...at].sort((a, b) => a - b)).toEqual(at)
}

describe('release to the test channel', () => {
  it('goes from the green run to the test channel in the order of the release, and never to stable', async () => {
    const w = world()
    expect(await go(w)).toEqual({ ok: true })
    order(w, 'git pull', 'gh run view 42', 'gh run download 42', 'evs-account refresh', 'pnpm install --frozen-lockfile', 'scripts/build-drm-release.sh --notarize --no-install', 'pnpm verify:app', 'node scripts/make-dmg.mjs', 'node scripts/publish-update.mjs', `git tag -s ${TAG}`, `git push origin ${TAG}`, 'gh run watch 77', 'gh release view')
    expect(published(w)).toBe(true)
    expect(w.ran.join('\n')).not.toMatch(/--channel stable|git push (?!origin v)|--force|--security-fix|tag -d|tag -f/)
    const build = w.ran.find((line) => line.startsWith('scripts/build-drm-release.sh')) as string
    expect(build).toContain('--update-feed https://lucium.app/updates/darwin-arm64/feed.json --test-feed https://test.lucium.app/updates/darwin-arm64/feed.json')
    expect(w.envs[build]).toMatchObject({ LUCIUM_KEYCHAIN_PROFILE: '/home/me/k.provisionprofile', PATH: expect.stringContaining('evs-venv/bin:/bin') })
    const publish = w.ran.filter((line) => line.startsWith('node scripts/publish-update.mjs'))
    expect(publish).toHaveLength(2)
    expect(publish[0]).toMatch(/--dry-run$/)
    expect(publish[1]).toContain('--channel test --no-engine-run Smoke (macOS) run 42 green')
    expect(publish[1]).toContain('passed only when run again alone: usage; not run on the runner: sec1-late')
    expect(w.envs[publish[1] as string]).toEqual({ LUCIUM_PUBLISH_SSH_KEY: '/home/me/key' })
    expect(w.asked).toHaveLength(2)
  })

  it('refuses everyone but the maintainer at a terminal, before running anything', async () => {
    for (const change of [{ env: { CLAUDECODE: '1' } }, { env: { CI: 'true' } }, { env: { GITHUB_ACTIONS: 'true' } }, { interactive: false }]) {
      const w = world(change as Partial<World>)
      await refused(w, /maintainer/)
      expect(w.ran).toEqual([])
    }
    await refused(world({ env: { CLAUDECODE: '1' } }), /CLAUDECODE/, { dryRun: true })
  })

  it('refuses a commit that is not main as GitHub has it, or changelogs without the date', async () => {
    await refused(world({ branch: 'feat/x' }), /not on main/)
    const dirty = world({ status: ' M package.json' })
    await refused(dirty, /not clean/)
    // Refused at the start: nothing of a dirty tree is built.
    expect(dirty.ran.some((line) => line.startsWith('scripts/build-drm-release.sh'))).toBe(false)
    await refused(world({ remoteMain: OTHER }), /not main on origin/)
    const w = world()
    w.files.set('CHANGELOG.fr.md', `## [${V}] - Unreleased\n`)
    await refused(w, /CHANGELOG\.fr\.md/)
  })

  it('rests on a green Smoke run of this very commit only', async () => {
    const red = { databaseId: 43, status: 'completed', conclusion: 'failure', headSha: COMMIT, createdAt: '2026-12-03T05:00:00Z' }
    for (const [change, why] of [
      [{ runs: [] }, /no finished/],
      [{ runs: [...world().runs, red] }, /ended "failure"/],
      [{ view: { ...world().view, conclusion: 'failure' } }, /not green/],
      [{ view: { ...world().view, status: 'in_progress' } }, /not green/],
      [{ view: { ...world().view, headSha: OTHER } }, /not green/],
      [{ view: { ...world().view, workflowName: 'CI' } }, /not of Smoke/],
      [{ summary: null }, /no summary\.json/],
      [{ summary: { ...world().summary, commit: OTHER } }, /not of cccc/],
      [{ summary: { ...world().summary, problems: ['machine 2: no report'] } }, /did not run/],
      [{ summary: { ...world().summary, unexpected: ['main'] } }, /main/],
      [{ summary: { ...world().summary, suites: 0 } }, /no suite/]
    ] as Array<[Partial<World>, RegExp]>) {
      const w = world(change)
      await refused(w, why)
      expect(w.ran.some((line) => line.startsWith('scripts/build') || line.startsWith('git tag -s'))).toBe(false)
    }
  })

  it('picks the last finished run, a cancelled one and one still running aside', () => {
    const run = (databaseId: number, conclusion: string, hour: number, status = 'completed') => ({ databaseId, status, conclusion, headSha: COMMIT, createdAt: `2026-12-03T0${hour}:00:00Z` })
    expect(pickRun([run(1, 'failure', 1), run(2, 'success', 2), run(3, 'cancelled', 3), run(4, '', 4, 'in_progress')], COMMIT)).toEqual({ id: '2' })
    expect(pickRun([run(2, 'success', 2)], OTHER)).toHaveProperty('problem')
  })

  it('stops at the first step that fails, and asks before the tag and before the publication', async () => {
    for (const fail of ['pnpm install', 'scripts/build-drm-release.sh', 'pnpm verify:app', 'node scripts/make-dmg.mjs', 'node scripts/publish-update.mjs']) {
      const w = world({ fail })
      await refused(w, /ended with code 1/)
      expect(w.ran.some((line) => line.startsWith('git tag -s') || line.startsWith('git push'))).toBe(false)
    }
    await refused(world({ lucium: true }), /quit Lucium/)
    const noTag = world({ answers: ['yes'] })
    await refused(noTag, /not confirmed/)
    expect(noTag.ran.some((line) => line.startsWith('git tag -s'))).toBe(false)
    await refused(world({ answers: [TAG, 'y'] }), /not confirmed/)
    await refused(world({ fail: 'gh run watch' }), /code 1/)
    await refused(world({ draftBody: 'nothing' }), /do not hold the sum/)
    await refused(world({ releaseRuns: [] }), /did not start/)
    await refused(world({ annotation: `${SUMS.join('\n')}\n` }), /not a signed tag/)
    await refused(world({ annotation: `${SUMS[0]}\n-----BEGIN SSH SIGNATURE-----` }), /does not hold the line/)
  })

  it('refuses a sum that is not the one of its file', async () => {
    const w = world()
    built(w)
    imaged(w)
    w.files.set(`${DMG}.sha256`, `${'0'.repeat(64)}  Lucium-${V}-arm64.dmg\n`)
    await refused(w, /is not the sum/)
  })

  it('started again, keeps the build of this commit and the tag it already made', async () => {
    const w = world({ localTag: true, remoteTag: true, answers: ['publish'] })
    built(w)
    imaged(w)
    expect(await go(w)).toEqual({ ok: true })
    expect(w.ran.some((line) => /^(scripts\/build|node scripts\/make-dmg|git tag -s|git push|evs-account)/.test(line))).toBe(false)
    expect(published(w)).toBe(true)
  })

  it('never builds again nor moves a tag once it exists', async () => {
    await refused(world({ localTag: true }), /does not hold the build/)
    const stale = world({ localTag: true })
    built(stale, OTHER)
    await refused(stale, /does not hold the build/)
    const again = world({ localTag: true })
    built(again)
    await refused(again, /does not hold the build/, { rebuild: true })
    const noImage = world({ localTag: true })
    built(noImage)
    await refused(noImage, /is gone/)
    await refused(world({ localTag: true, tagCommit: OTHER }), /another commit/)
    await refused(world({ remoteTag: true }), /on origin and not here/)
  })

  // The green run is of COMMIT: nothing of another commit may be tagged or published, whenever HEAD moves.
  const nothingLeft = (w: World): void => expect(w.ran.filter((line) => /^(git tag -s|git push)/.test(line))).toEqual([])

  it('stops when the build just made is not of the commit of the green run', async () => {
    const w = world({ buildsFrom: OTHER })
    await refused(w, /the build is of dddd/)
    nothingLeft(w)
    expect(w.ran).not.toContain('node scripts/make-dmg.mjs')
  })

  it('stops when HEAD moves or a file changes during the build or while a question waits', async () => {
    const moved = world()
    moved.during = () => void (moved.head = OTHER)
    await refused(moved, /HEAD moved from cccc/)
    nothingLeft(moved)
    const dirty = world()
    dirty.during = () => void (dirty.status = ' M scripts/publish-update.mjs')
    await refused(dirty, /not clean any more/)
    nothingLeft(dirty)
    const rebuilt = world()
    rebuilt.during = () => built(rebuilt, OTHER)
    await refused(rebuilt, /the build is of dddd/)
    nothingLeft(rebuilt)
    const other = world()
    other.during = () => {
      other.files.set(DMG, 'another image')
      other.files.set(`${DMG}.sha256`, `${sha('another image')}  Lucium-${V}-arm64.dmg\n`)
    }
    await refused(other, /changed during the run/)
    nothingLeft(other)
    // After the tag, before the publication.
    const late = world()
    late.during = (question) => void (question.includes('TEST channel') && (late.head = OTHER))
    await refused(late, /HEAD moved/)
  })

  it('names the commit in the tag, and pushes it only if the tag names that commit', async () => {
    const w = world()
    expect(await go(w)).toEqual({ ok: true })
    expect(w.ran.some((line) => line.startsWith(`git tag -s ${TAG} ${COMMIT} -m ${TAG} -m `))).toBe(true)
    const wrong = world({ tagCommit: OTHER })
    await refused(wrong, /it is not pushed/)
    expect(wrong.ran.some((line) => line.startsWith('git push'))).toBe(false)
  })

  it('keeps no build made from a modified tree, nor an archive its record does not describe', async () => {
    const unclean = world({ localTag: true })
    built(unclean)
    unclean.files.set(RECORD, unclean.files.get(RECORD)?.replace('"clean":true', '"clean":false') as string)
    await refused(unclean, /tree was modified/)
    const swapped = world({ localTag: true })
    built(swapped)
    swapped.files.set(ZIP, 'another archive')
    await refused(swapped, /made again without its record/)
    nothingLeft(swapped)
  })

  it('keeps or publishes no build without the two update feeds in its archive', async () => {
    for (const feeds of [[], [UPDATE_FEED], [TEST_FEED]]) {
      const kept = world()
      built(kept, COMMIT, feeds)
      imaged(kept)
      expect(await go(kept)).toEqual({ ok: true })
      expect(kept.ran.some((line) => line.startsWith('scripts/build-drm-release.sh'))).toBe(true)
      expect(kept.said.some((line) => line.includes('without the update feed'))).toBe(true)
    }
    const made = world({ buildsFeeds: [UPDATE_FEED] })
    await refused(made, /without the update feed/)
    nothingLeft(made)
    const tagged = world({ localTag: true })
    built(tagged, COMMIT, [])
    imaged(tagged)
    await refused(tagged, /without the update feed/)
    const unreadable = world({ localTag: true })
    built(unreadable)
    unreadable.files.delete(`${ZIP}!asar`)
    await refused(unreadable, /app\.asar cannot be read: unzip: no such file/)
  })

  it('names the trial by hand in the one question of a run started again after the push', async () => {
    const w = world({ localTag: true, remoteTag: true, answers: ['publish'] })
    built(w)
    imaged(w)
    expect(await go(w)).toEqual({ ok: true })
    expect(w.asked).toHaveLength(1)
    expect(w.asked[0]).toMatch(new RegExp(`tried dist-drm/Lucium-${V.replaceAll('.', '\\.')}-arm64\\.dmg by hand`))
  })

  // The usual first run: the release pull request was merged on GitHub, the main of this Mac is still at the version before, which is tagged.
  it('reads the version once main is pulled, not the one of before', async () => {
    const w = world()
    const merged = ['package.json', 'CHANGELOG.md', 'CHANGELOG.fr.md'].map((file) => [file, w.files.get(file) as string] as const)
    w.files.set('package.json', JSON.stringify({ version: '9.8.6' }))
    w.files.set('CHANGELOG.md', '## [9.8.6] - 2026-11-30\n')
    w.files.set('CHANGELOG.fr.md', '## [9.8.6] - 2026-11-30\n')
    w.pull = () => merged.forEach(([file, text]) => w.files.set(file, text))
    const run = deps(w)
    // v9.8.6 exists on this Mac and names the commit of that release.
    const result = await releaseToTest(OPTIONS, {
      ...run,
      run: (program, args, options) => {
        const line = `${program} ${args.join(' ')}`
        if (line === 'git rev-parse -q --verify refs/tags/v9.8.6') return { status: 0, stdout: '', stderr: '' }
        if (line === 'git rev-parse v9.8.6^{commit}') return { status: 0, stdout: OTHER, stderr: '' }
        return run.run(program, args, options)
      }
    })
    expect(result).toEqual({ ok: true })
    expect(w.ran).toContain(`git push origin ${TAG}`)
    expect(w.ran.join('\n')).not.toContain('9.8.6')
  })

  it('refuses before the build and the tag when the SSH key of the publication is not there', async () => {
    const w = world()
    w.files.delete('/home/me/key')
    await refused(w, /the SSH key \/home\/me\/key does not exist/)
    expect(w.ran.some((line) => /^(scripts\/build|git tag -s|git push)/.test(line))).toBe(false)
    // No key named: the one publish-update.mjs would take.
    const unnamed = world()
    unnamed.files.set(CONFIG, JSON.stringify({ signIdentity: 'x', notaryProfile: 'p', keychainProfile: 'k' }))
    await refused(unnamed, new RegExp(`\\.ssh/${DEFAULT_SSH_KEY} does not exist`))
    unnamed.files.set(`/home/me/.ssh/${DEFAULT_SSH_KEY}`, '')
    unnamed.answers = [TAG, 'publish']
    expect(await go(unnamed)).toEqual({ ok: true })
    const publish = unnamed.ran.find((line) => line.startsWith('node scripts/publish-update.mjs')) as string
    expect(unnamed.envs[publish]).toEqual({ LUCIUM_PUBLISH_SSH_KEY: `/home/me/.ssh/${DEFAULT_SSH_KEY}` })
  })

  it('hands the EVS folder of the Mac to the build, which reads LUCIUM_EVS_BIN', async () => {
    const w = world({ env: { PATH: '/bin', LUCIUM_EVS_BIN: '/opt/evs' } })
    expect(await go(w)).toEqual({ ok: true })
    const build = w.ran.find((line) => line.startsWith('scripts/build-drm-release.sh')) as string
    for (const line of ['evs-account refresh', build, 'node scripts/make-dmg.mjs']) {
      expect(w.envs[line], line).toMatchObject({ LUCIUM_EVS_BIN: '/opt/evs', PATH: '/opt/evs:/bin' })
    }
  })

  // The tag was made by a run that stopped before the push: the one question is « Push it? », and HEAD can move while it waits.
  it('pushes no tag of an earlier run when HEAD moves while it asks', async () => {
    const w = world({ localTag: true })
    built(w)
    imaged(w)
    w.during = () => void (w.head = OTHER)
    await refused(w, /HEAD moved/)
    expect(w.asked).toHaveLength(1)
    expect(w.asked[0]).toContain('Push it?')
    nothingLeft(w)
  })

  it('refuses what it cannot read: a command that fails, a version, a list of the summary, a sum that is not there', async () => {
    await refused(world({ fail: 'git ls-remote origin refs/heads/main' }), /git ls-remote origin refs\/heads\/main failed: no/)
    const version = world()
    version.files.set('package.json', JSON.stringify({ version: '9.8' }))
    await refused(version, /"9\.8" is not a version/)
    await refused(world({ summary: { ...world().summary, passedAlone: 'usage' } }), /"passedAlone" is not a list/)
    const unsummed = world()
    built(unsummed)
    imaged(unsummed)
    unsummed.files.delete(`${ZIP}.sha256`)
    await refused(unsummed, /or its \.sha256 is not there/)
    nothingLeft(unsummed)
  })

  it('refuses a tag of origin that is not the one of this Mac', async () => {
    const w = world({ localTag: true, remoteTag: true, answers: ['publish'] })
    built(w)
    imaged(w)
    const run = deps(w)
    const result = await releaseToTest(OPTIONS, {
      ...run,
      run: (program, args, options) => (`${program} ${args.join(' ')}` === `git rev-parse refs/tags/${TAG}` ? { status: 0, stdout: 'f'.repeat(40), stderr: '' } : run.run(program, args, options))
    })
    expect(result.ok ? 'done' : result.problem).toMatch(/is not the tag of this Mac/)
    expect(published(w)).toBe(false)
  })

  it('a dry run reads only: nothing is changed and nothing is asked', async () => {
    const w = world({ interactive: false, answers: [] })
    expect(await go(w, { dryRun: true })).toEqual({ ok: true })
    expect(w.ran.filter((line) => CHANGES.test(line))).toEqual([])
    expect(w.asked).toEqual([])
    expect(w.said.some((line) => line.startsWith('[dry run] git push origin'))).toBe(true)
  })

  it('says what is missing in the file of the Mac, and refuses a key it does not know', async () => {
    const read = (text: string, env: Record<string, string> = {}) => readConfig({ home: '/h', env, exists: () => true, readText: () => text })
    expect(() => read('{}')).toThrow(/missing: signIdentity/)
    expect(() => read('{')).toThrow(/is not JSON/)
    expect(() => read('[]')).toThrow(/not a JSON object/)
    expect(() => read('{"token":"x"}')).toThrow(/unknown key/)
    expect(() => read('{"signIdentity":1}')).toThrow(/not a text/)
    expect(read('{"signIdentity":"a","notaryProfile":"b","keychainProfile":"c"}', { LUCIUM_NOTARY_PROFILE: 'env' }).notaryProfile).toBe('env')
  })

  it('reads its options and refuses the others', () => {
    expect(parseReleaseTestArgs(['--dry-run', '--run', '12', '--rebuild'])).toEqual({ ok: true, options: { dryRun: true, rebuild: true, run: '12' } })
    for (const argv of [['--run'], ['--run', 'x'], ['--channel', 'stable'], ['--yes']]) expect(parseReleaseTestArgs(argv).ok).toBe(false)
  })

  it('says at the end that stable needs the engine record this command did not write', async () => {
    const w = world({ interactive: false, answers: [] })
    expect(await go(w, { dryRun: true })).toEqual({ ok: true })
    const last = w.said.at(-1) ?? ''
    expect(last).toContain('wrote no out-engine/release-run.json')
    expect(last).toContain('pnpm test:engine:release')
    expect(last).toContain('--no-engine-run "<reason>"')
  })

  it('writes a reason the publication accepts', () => {
    const reason = engineReason({ id: '1', url: 'u', suites: 1, checks: 1, passedAlone: [], notRun: [] }, COMMIT)
    expect(reason.length).toBeGreaterThan(gate.MIN_REASON)
    expect(reason).toContain('pnpm test:engine:release not run on this Mac')
  })
})
