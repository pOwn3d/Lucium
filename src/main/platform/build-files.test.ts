import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { REPOSITORY_URL } from '@shared/about'
import { isOpenedCommunityPath } from '@shared/boost-share'
import { launcherWindowFromArgv } from '@shared/launch-flags'
import { localFileUrl } from '@shared/local-documents'
import { WINDOWS_DEFAULT_APPS_URL, WINDOWS_URL_PROGID } from '@shared/default-browser'
import { posix } from '../windows.test-support'

// The files that build Lucium for the other systems are drafts that nobody has run. What they must never do is checked here as text, because the
// two things that would hurt (publishing something, signing with something that is not the project's) happen silently once a workflow runs.
const read = (relative: string): string => readFileSync(fileURLToPath(new URL(`../../../${relative}`, import.meta.url)), 'utf8')

/** The names of the seven checks the rules of `main` require (ci.yml and pr-conventions.yml): no other workflow may give one of its jobs such a name. */
const REQUIRED_CHECKS = ['Type check', 'Lint', 'Unit tests (Linux)', 'Unit tests (macOS)', 'Build (macOS, unsigned)', 'DCO', 'PR title']

/** The lines of a YAML file that are not comments, so that a comment saying "no secret" cannot be mistaken for a use. */
const code = (text: string): string => text.split('\n').filter((line) => !line.trimStart().startsWith('#')).join('\n')

describe('.github/workflows/build.yml', () => {
  const raw = read('.github/workflows/build.yml')
  const workflow = code(raw)

  it('cross-builds the two Windows installers, after fetching the koffi binary an x64 runner leaves out', () => {
    expect(workflow).toMatch(/^ {12}targets: --win nsis --x64 --arm64$/m)
    const fetch = workflow.indexOf("if: ${{ inputs.package && runner.os == 'Windows' }}\n        run: pnpm install --frozen-lockfile --ignore-scripts --cpu=arm64,x64\n")
    expect(fetch).toBeGreaterThan(0)
    expect(fetch).toBeLessThan(workflow.indexOf('electron-builder ${{ matrix.targets }}'))
  })

  it('reads no secret and publishes nothing', () => {
    expect(workflow).not.toMatch(/secrets\./)
    expect(workflow).not.toMatch(/GITHUB_TOKEN|GH_TOKEN|CSC_LINK|CSC_KEY_PASSWORD|APPLE_|WIN_CSC/)
    expect(workflow).not.toMatch(/gh release|action-gh-release|softprops|npm publish|--publish (always|onTag|onTagOrDraft)/)
    expect(workflow).toMatch(/--publish never/)
  })

  it('has a read-only token and is started by hand or by a version tag, never by a pull request from a fork', () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m)
    expect(workflow).not.toMatch(/contents: write/)
    expect(workflow).not.toMatch(/pull_request_target/)
    expect(workflow).toMatch(/^on:\n {2}workflow_dispatch:/m)
    // The tag is the check that a version packages (the release workflow builds nothing). No branch, no pull request, no timer.
    expect(workflow).toMatch(/^ {2}push:\n {4}tags: \['v\*'\]\n\n/m)
    expect(workflow).not.toMatch(/^ {2}(pull_request|schedule):/m)
    expect(workflow).not.toMatch(/branches:/)
  })

  it('does not look for a signing identity, and lets Windows and Linux fail without failing the run', () => {
    expect(workflow).toMatch(/CSC_IDENTITY_AUTO_DISCOVERY: 'false'/)
    expect(workflow).toMatch(/continue-on-error: \$\{\{ matrix\.experimental \}\}/)
    expect(workflow).toMatch(/os: windows-latest\n\s+experimental: true/)
    expect(workflow).toMatch(/os: ubuntu-latest\n\s+experimental: true/)
  })

  // electron-builder downloads its Windows and Linux tools, and Electron itself, from an address a variable can move: the workflows leave it alone.
  it('never moves the address electron-builder and Electron download from', () => {
    const folder = (relative: string): string[] => readdirSync(fileURLToPath(new URL(`../../../${relative}`, import.meta.url)))
    // The steps of the local actions (.github/actions/<name>/action.yml) run in the workflows: they are held to the same rule.
    const files = [...folder('.github/workflows/').filter((name) => /\.ya?ml$/.test(name)).map((name) => `.github/workflows/${name}`), ...folder('.github/actions/').map((name) => `.github/actions/${name}/action.yml`)]
    expect(files).toContain('.github/actions/setup/action.yml')
    for (const file of files) {
      expect(code(read(file)), file).not.toMatch(/(?:ELECTRON(?:_BUILDER)?_(?:BINARIES_)?(?:CUSTOM_DIR|MIRROR|NIGHTLY_MIRROR))|electron_(?:builder_binaries_)?mirror/i)
      // Nor moves a tool download elsewhere, nor tells the electron package to drop the sums the lockfile pins (install.js).
      expect(code(read(file)), file).not.toMatch(/ELECTRON_BUILDER_BINARIES_DOWNLOAD_OVERRIDE_URL|electron_use_remote_checksums/i)
    }
  })

  it('keeps the packages three days and only when asked', () => {
    expect(workflow).toMatch(/retention-days: 3/)
    expect(workflow.match(/if: \$\{\{ inputs\.package \}\}/g)?.length).toBe(2)
  })
})

// The Linux test suite (linux.yml): it starts the application on a runner, with `sudo` for the AppArmor profile and the package manager. What it must never
// do is checked as text: switch the sandbox of Chromium off, hand anything out, sign, hold a secret, take the name of a required check, or run on the rights
// of a fork.
describe('.github/workflows/linux.yml', () => {
  const workflow = code(read('.github/workflows/linux.yml'))
  const script = code(read('scripts/linux-ci.sh'))

  it('never switches the sandbox of Chromium off: no switch, no variable, in the workflow, its script and the launcher of the E2E tests', () => {
    const off = /--no-sandbox|--disable-setuid-sandbox|--disable-gpu-sandbox|--disable-seccomp-filter-sandbox|ELECTRON_DISABLE_SANDBOX|\bno-sandbox\b/
    expect(workflow).not.toMatch(off)
    expect(code(read('tests/e2e/launch.ts').replaceAll('//', '#'))).not.toMatch(off)
    // Not passing the switch is not enough: Playwright adds `--no-sandbox` to every launch of Electron on Linux unless `chromiumSandbox` is set, and without
    // the sandbox no extension worker runs a preload script (tests/e2e/launch.ts). The launcher says it, and tests/e2e/smoke.spec.ts reads the command line.
    expect(code(read('tests/e2e/launch.ts').replaceAll('//', '#'))).toMatch(/chromiumSandbox: true/)
    // The script talks about the switch to find it in a process and to say that it is refused, never to pass it.
    for (const line of script.split('\n').filter((candidate) => off.test(candidate))) expect(line).toMatch(/grep|fail |refused/)
    // And what proves the sandbox is on: a renderer without a seccomp filter fails the smoke test.
    expect(script).toMatch(/\[ "\$seccomp" = 2 \] \|\| \{ fail /)
  })

  it('reads no secret, signs nothing and leaves the packages on the runner', () => {
    expect(workflow).not.toMatch(/secrets\./)
    expect(workflow).not.toMatch(/GITHUB_TOKEN|GH_TOKEN|CSC_LINK|CSC_KEY_PASSWORD|APPLE_|WIN_CSC/)
    expect(workflow).not.toMatch(/gh release|action-gh-release|softprops|npm publish|--publish (always|onTag|onTagOrDraft)/)
    expect(workflow).toMatch(/--publish never/)
    expect(workflow).toMatch(/CSC_IDENTITY_AUTO_DISCOVERY: 'false'/)
    expect(workflow).not.toMatch(/contents: write|pull_request_target|workflow_run/)
    expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m)
    expect(workflow.match(/^ {4}permissions:\n {6}contents: read$/gm)).toHaveLength(4)
  })

  it('runs on a pull request that touches the code, every night and by hand, and builds nothing for macOS', () => {
    expect(workflow).toMatch(/^on:\n {2}pull_request:\n {4}paths:\n/m)
    expect(workflow).toContain("      - 'src/**'\n")
    expect(workflow).toContain("      - 'tests/e2e/**'\n")
    expect(workflow).toContain("      - 'electron-builder.yml'\n")
    expect(workflow).toMatch(/^ {2}schedule:\n {4}- cron: '\d+ \d+ \* \* \*'\n {2}workflow_dispatch:$/m)
    expect(workflow).not.toMatch(/macos|windows/)
  })

  it('names its jobs so that none is mistaken for a required check of main, and none is one', () => {
    const names = [...workflow.matchAll(/^ {4}name: (.+)$/gm)].map((match) => match[1]!)
    expect(names).toEqual(['Linux packages (${{ matrix.arch }})', 'Attestation (Linux)', 'Fedora (x64)', 'E2E (Linux, xvfb)'])
    for (const name of names) expect(REQUIRED_CHECKS).not.toContain(name)
    // The names ci.yml and pr-conventions.yml give the required checks are still there, written once each.
    const gates = code(read('.github/workflows/ci.yml')) + code(read('.github/workflows/pr-conventions.yml'))
    for (const name of REQUIRED_CHECKS) expect(gates.match(new RegExp(`^ {4}name: ${name.replace(/[()]/g, '\\$&')}$`, 'gm')), name).toHaveLength(1)
  })

  it('makes the AppImage and the deb for x64 and for arm64, the rpm for x64, unsigned, and keeps them under names that say so', () => {
    expect(workflow).toMatch(/- arch: x64\n {12}os: ubuntu-24\.04\n {12}flag: --x64\n {12}targets: AppImage deb rpm\n {10}- arch: arm64\n {12}os: ubuntu-24\.04-arm\n {12}flag: --arm64\n {12}targets: AppImage deb\n/)
    expect(workflow).toMatch(/electron-builder --linux "\$\{targets\[@\]\}" "\$ARCH_FLAG" --publish never/)
    expect(workflow).toMatch(/mv "\$file" "\$\{file%\.\*\}-UNSIGNED-check-build\.\$\{file##\*\.\}"/)
    expect(workflow).toMatch(/name: lucium-linux-\$\{\{ matrix\.arch \}\}-UNSIGNED-check-build\n {10}path: dist\/\*-UNSIGNED-check-build\.\*\n {10}if-no-files-found: error\n {10}retention-days: 7\n/)
  })

  // Beta 1.1.7: the arm64 AppImage printed "error while loading shared libraries: libz.so" on an Ubuntu without zlib1g-dev, because its runtime lists the
  // library without a version. The runner has the package, so starting the file passes: only the list of libraries can show it.
  it('fails when the runtime of the AppImage asks for a library of the system', () => {
    const step = /needed="\$\(readelf -d dist\/\*-UNSIGNED-check-build\.AppImage \| awk '([^']+)'\)"\n\s+if \[ -n "\$needed" \]; then [^\n]*exit 1; fi\n\s+sha256sum /.exec(workflow)
    expect(step, 'the step that reads the libraries of the runtime').not.toBeNull()
    // The program is the one the runner runs, applied to what `readelf -d` prints: the legacy arm64 runtime, then a static one (no NEEDED line).
    const libraries = (readelf: string): string => execFileSync('awk', [step![1]!], { input: readelf, encoding: 'utf8' }).trim()
    const header = ' 0x000000000000000c (INIT)               0x400\n 0x000000000000001d (RUNPATH)            Library runpath: [/deps/lib]\n'
    expect(libraries(` 0x0000000000000001 (NEEDED)             Shared library: [libpthread.so.0]\n 0x0000000000000001 (NEEDED)             Shared library: [libz.so]\n${header}`)).toBe('[libpthread.so.0]\n[libz.so]')
    expect(libraries(header)).toBe('')
  // Two processes, and nothing else to wait for: on a loaded Windows runner the first start of `awk` (Git's) alone passes the 5 s a test has by default.
  }, 60_000)

  it('fails when the deb carries a file writable by group or others', () => {
    expect(workflow).toContain(`writable="$(awk 'substr($1, 6, 1) == "w" || substr($1, 9, 1) == "w" { print $1, $6 }' "$RUNNER_TEMP/deb-contents.txt")"`)
    expect(workflow).toMatch(/if \[ -n "\$writable" \]; then [^\n]*exit 1; fi/)
  })

  it('starts the packages themselves: the deb installed with apt, the AppImage as the machine has it and once user namespaces are allowed', () => {
    expect(workflow).toContain('apt-get install -y ./dist/*-UNSIGNED-check-build.deb')
    expect(workflow).toMatch(/smoke "deb-\$\{\{ matrix\.arch \}\}" start \/usr\/bin\/lucium/)
    expect(workflow).toMatch(/if unshare -Ur true 2>\/dev\/null; then expect=start; fi\n\s+bash scripts\/linux-ci\.sh smoke "appimage-\$\{\{ matrix\.arch \}\}-as-is" "\$expect" "\$appimage"/)
    expect(workflow).toMatch(/bash scripts\/linux-ci\.sh unrestrict\n[\s\S]*smoke "appimage-\$\{\{ matrix\.arch \}\}-userns" start /)
  })

  it('runs the Playwright suite under a virtual screen, after the profile that lets the Electron binary of the tests create its sandbox', () => {
    expect(workflow).toMatch(/sandbox-profile "\$\(node -p "require\('electron'\)"\)"\n/)
    expect(workflow).toMatch(/xvfb-run --auto-servernum --server-args='-screen 0 1920x1080x24' pnpm exec playwright test\n/)
    expect(workflow.indexOf('linux-ci.sh sandbox-profile')).toBeLessThan(workflow.indexOf('pnpm exec playwright test'))
  })

  it('leaves the other workflows alone: the engine chain stays in smoke-macos.yml, and ci.yml starts no window', () => {
    expect(workflow).not.toMatch(/pnpm test:engine/)
    expect(code(read('.github/workflows/ci.yml'))).not.toMatch(/linux-ci\.sh|xvfb|playwright/)
  })

  it('refuses to run its script anywhere but on Linux', () => {
    expect(script).toMatch(/if \[ "\$\(uname -s\)" != Linux \]; then\n\s+echo "linux-ci\.sh: Linux only[^\n]*\n\s+exit 2\n/)
  })
})

// The iOS check (ios.yml): `scripts/ios-check.sh` on a macOS runner, for a change of ios/ only. What it must never do is checked as text: run when nothing of ios/
// changed, cost anything on a private repository, sign or send something to Apple, hold a secret or a cache, use a tool that nobody pinned, open a window,
// or take the name of a required check.
describe('.github/workflows/ios.yml', () => {
  const workflow = code(read('.github/workflows/ios.yml'))
  const script = code(read('scripts/ios-check.sh'))

  it('runs on a pull request that touches ios/, the script or the workflow, and by hand: never on a timer, a push or a fork with more rights', () => {
    expect(workflow).toMatch(/^on:\n {2}pull_request:\n {4}paths:\n {6}- 'ios\/\*\*'\n {6}- 'scripts\/ios-check\.sh'\n {6}- '\.github\/workflows\/ios\.yml'\n {2}workflow_dispatch:\n\n/m)
    expect(workflow).not.toMatch(/^ {2}(push|schedule):|pull_request_target|workflow_run|paths-ignore|branches:/m)
  })

  it('has a read-only token, no secret, no signature, nothing sent to Apple and nothing kept', () => {
    expect(workflow).toMatch(/^permissions: \{\}$/m)
    expect(workflow.match(/^ {4}permissions:\n {6}contents: read$/gm)).toHaveLength(1)
    expect(workflow).not.toMatch(/secrets\.|GITHUB_TOKEN|GH_TOKEN|CSC_|APPLE_|write/)
    expect(workflow).not.toMatch(/xcodebuild archive|-exportArchive|altool|notarytool|testflight|allowProvisioningUpdates|DEVELOPMENT_TEAM|\.p12|\.p8|\.mobileprovision/i)
    // The project is built by the script with an ad hoc signature of the simulator only (identity `-`, "Sign to Run Locally": no certificate, no team, no profile;
    // the simulator's keychain answers errSecMissingEntitlement to an application with no signature at all, and the synchronisation keeps its key there,
    // docs/synchronisation.md section 3.3). Any other identity is refused. Nothing of the run is uploaded or cached (workflow-hygiene.test.ts: no pnpm cache outside ci.yml).
    expect(script).toMatch(/CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=- /)
    expect(script).not.toMatch(/CODE_SIGN_IDENTITY=(?!- )/)
    expect(script).not.toMatch(/\barchive\b|-exportArchive|altool|notarytool|DEVELOPMENT_TEAM|PROVISIONING_PROFILE|\bcodesign\b/)
    expect(workflow).not.toMatch(/upload-artifact|actions\/cache|\bcache:|\.\/\.github\/actions\/setup/)
  })

  it('is skipped while the repository is private, on a runner that is pinned: macOS minutes are free on a public repository only', () => {
    expect(workflow).toContain("    if: ${{ !github.event.repository.private || github.event_name == 'workflow_dispatch' }}\n")
    expect(workflow.match(/^\s+if:.*$/gm)).toHaveLength(1)
    expect(workflow.match(/^ {4}runs-on: .*$/gm)).toEqual(['    runs-on: macos-26'])
    expect(workflow).not.toMatch(/macos-latest|continue-on-error|\|\| true|\|\| :|set \+e/)
    expect(workflow).toMatch(/^ {4}timeout-minutes: \d+$/m)
  })

  it('pins the Xcode it tests with, and checks the SHA-256 of XcodeGen before it runs it (no `brew install`, no version that moves)', () => {
    expect(workflow).toMatch(/^ {6}DEVELOPER_DIR: \/Applications\/Xcode_\d+\.\d+\.app\/Contents\/Developer$/m)
    expect(workflow).toMatch(/^ {6}XCODEGEN_VERSION: '\d+\.\d+\.\d+'$/m)
    expect(workflow).toMatch(/^ {6}XCODEGEN_SHA256: [0-9a-f]{64}$/m)
    expect(workflow).toContain('"https://github.com/yonaskolb/XcodeGen/releases/download/${XCODEGEN_VERSION}/xcodegen.zip"')
    expect(workflow).toContain('echo "${XCODEGEN_SHA256}  $dir/xcodegen.zip" | shasum -a 256 -c -')
    // The check comes before the archive is unpacked or its binary put on the PATH, and `set -e` makes a wrong sum stop the step.
    const step = workflow.slice(workflow.indexOf('- name: XcodeGen'))
    expect(step.indexOf('shasum -a 256 -c')).toBeGreaterThan(step.indexOf('curl '))
    expect(step.indexOf('shasum -a 256 -c')).toBeLessThan(step.indexOf('unzip '))
    expect(step.indexOf('unzip ')).toBeLessThan(step.indexOf('>> "$GITHUB_PATH"'))
    expect(step).toContain('set -euo pipefail')
    expect(workflow).not.toMatch(/brew (install|upgrade|update)|npx |latest/)
  })

  it('runs the script a maintainer runs on a Mac, and the simulator it boots is the one the workflow looks for', () => {
    expect(workflow).toMatch(/\n {6}- name: Tests \(LuciumKit, then the application on a simulator\)\n {8}run: bash scripts\/ios-check\.sh\n$/)
    // The defaults of the script and what the "Simulator" step looks for are the same runtime and device: one cannot change without the other.
    for (const fact of ['com.apple.CoreSimulator.SimRuntime.iOS-26-5']) {
      expect(script, fact).toContain(fact)
      expect(workflow, fact).toContain(fact)
    }
    expect(script).toContain('com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro')
    expect(workflow).toContain("xcrun simctl list devicetypes | grep -F 'iPhone 17 Pro'")
    expect(workflow).toMatch(/if ! xcrun simctl list runtimes \| grep -F 'com\.apple\.CoreSimulator\.SimRuntime\.iOS-26-5' \| grep -vq unavailable; then\n[^\n]*::error[^\n]*\n\s+exit 1\n\s+fi\n/)
  })

  it('opens no window: the simulator is booted by simctl, never through Simulator.app or `open`, and is shut down and deleted when the script ends', () => {
    expect(workflow).not.toMatch(/Simulator\.app|\bopen -|osascript|screencapture/)
    expect(script).not.toMatch(/Simulator\.app|\bopen -|osascript/)
    expect(script).toMatch(/xcrun simctl boot "\$udid"/)
    expect(script).toMatch(/trap cleanup EXIT/)
    expect(script).toMatch(/xcrun simctl shutdown "\$udid"/)
    expect(script).toMatch(/xcrun simctl delete "\$udid"/)
  })

  it('names its job so that none is mistaken for a required check of main, and none is one; the maintainers guide describes it', () => {
    const names = [...workflow.matchAll(/^ {4}name: (.+)$/gm)].map((match) => match[1]!)
    expect(names).toEqual(['iOS (build and tests, simulator)'])
    for (const name of names) expect(REQUIRED_CHECKS).not.toContain(name)
    expect(read('docs/community/maintainers.md')).toContain('`ios.yml`')
  })
})

describe('electron-builder.yml', () => {
  const config = code(read('electron-builder.yml'))

  it('gives the Linux package a synopsis: the .deb description starts with it, and an empty one is shown as nothing', () => {
    const linux = config.slice(config.indexOf('\nlinux:'))
    expect(linux).toMatch(/^ {2}synopsis: \S.*\S$/m)
  })

  // electron-builder writes a section for each action but not the key `Actions`, without which a desktop shows none of them.
  it('gives the Linux launcher the two windows of the menu of the Dock, listed and with a switch Lucium reads', () => {
    const linux = config.slice(config.indexOf('\nlinux:'))
    const listed = /^ {6}Actions: (.*)$/m.exec(linux)![1]!.split(';').filter(Boolean)
    expect(listed).toEqual(['new-window', 'new-private-window'])
    const windows = listed.map((id) => {
      const section = linux.slice(linux.indexOf(`\n      ${id}:\n`))
      return launcherWindowFromArgv(/^ {8}Exec: (.*)$/m.exec(section)![1]!.split(' '))
    })
    expect(windows).toEqual(['new', 'private'])
  })

  // Beta 1.1.7: the legacy toolset (the default) gives the arm64 AppImage a runtime that needs `libz.so`, so it did not start on an Ubuntu 24.04 without
  // zlib1g-dev. The static runtime lists no library, and its version is one electron-builder knows a checksum for (it refuses a download it cannot verify).
  it('packs the AppImage with the static runtime, not the legacy one that asks the system for libz.so', () => {
    const version = /^toolsets:\n {2}appimage: '(\d+\.\d+\.\d+)'$/m.exec(config)?.[1]
    expect(version, 'toolsets.appimage').toBeDefined()
    expect(version).not.toBe('0.0.0')
    const builderToolsets = createRequire(createRequire(import.meta.url).resolve('electron-builder/package.json'))('app-builder-lib/out/toolsets/linux.js') as {
      appimageChecksums: Record<string, Record<string, string>>
    }
    expect(Object.keys(builderToolsets.appimageChecksums[version!] ?? {})).toEqual(['appimage-tools-runtime-20251108.tar.gz'])
  })

  it('keeps what the macOS build had: unsigned, the directory target first, the fuses', () => {
    expect(config).toMatch(/^ {2}identity: null$/m)
    expect(config).toMatch(/^ {2}target:\n {4}- target: dir\n {6}arch: \[arm64\]/m)
    for (const fuse of ['runAsNode: false', 'enableNodeOptionsEnvironmentVariable: false', 'enableNodeCliInspectArguments: false', 'onlyLoadAppFromAsar: true', 'resetAdHocDarwinSignature: true']) {
      expect(config, fuse).toContain(fuse)
    }
    expect(config).toMatch(/^appId: app\.lucium\.browser$/m)
  })

  it('leaves the engine tests and their helpers out of the package', () => {
    // The exclusions of `files`, each as the expression of the file names it takes out of out/main.
    const excluded = [...config.matchAll(/^ {2}- '!out\/main\/([^'/]+)'$/gm)].map((match) => new RegExp(`^${match[1]!.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`))
    const mainDir = fileURLToPath(new URL('..', import.meta.url))
    const sources = (readdirSync(mainDir, { recursive: true, encoding: 'utf8' }) as string[]).map((file) => posix(file)).filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    // A suite, or a helper of the tests: the bundler names a piece after the module it is made for (`smoke-run-PcDh0X2Q.js`).
    const testOnly = sources.filter((file) => /(^|\/)smoke[^/]*\.ts$/.test(file) || /test-support\.ts$/.test(file))
    expect(testOnly.length).toBeGreaterThan(60)
    expect(testOnly).toContain('smoke-run.ts')
    expect(testOnly).toContain('importers/app-bundles.test-support.ts')
    const shipped = testOnly.filter((file) => {
      const piece = `${file.split('/').pop()!.replace(/\.ts$/, '')}-PcDh0X2Q.js`
      return !excluded.some((pattern) => pattern.test(piece))
    })
    expect(shipped).toEqual([])
    // And the exclusions take nothing else: the entry of the main process and an ordinary piece stay.
    for (const kept of ['index.js', 'runtime-44vBwoko.js', 'model-D59hRkrE.js']) expect(excluded.some((pattern) => pattern.test(kept)), kept).toBe(false)
  })

  it('declares one command scheme, lucium, and no alias', () => {
    expect(config.match(/CFBundleURLSchemes: \[.*\]/g)).toEqual(['CFBundleURLSchemes: [http, https]', 'CFBundleURLSchemes: [lucium]'])
  })

  it('builds Windows and Linux without any certificate and without publishing', () => {
    expect(config).not.toMatch(/cscLink|cscKeyPassword|certificateFile|certificateSubjectName|signtoolOptions|azureSignOptions|publisherName/)
    expect(config).not.toMatch(/^ *publish:/m)
    expect(config).toMatch(/- target: nsis/)
    expect(config).toMatch(/- target: AppImage/)
    expect(config).toMatch(/- target: deb/)
    expect(config).toMatch(/- target: rpm\n {6}arch: \[x64\]/)
  })

  it('gives the Windows build its own icon, an .ico with every size Windows asks for', () => {
    expect(config).toMatch(/^win:\n(?: {2}.*\n)*? {2}icon: build\/icon\.ico$/m)
    const ico = readFileSync(fileURLToPath(new URL('../../../build/icon.ico', import.meta.url)))
    // ICONDIR: reserved 0, type 1 (icon), number of images; then 16 bytes per image whose first byte is the width (0 stands for 256).
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2)]).toEqual([0, 1])
    const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16] || 256).sort((a, b) => a - b)
    expect(sizes).toEqual([16, 24, 32, 48, 64, 128, 256])
  })

  it('makes one Windows installer per processor, x64 and arm64, and no installer that carries both', () => {
    const win = config.slice(config.indexOf('\nwin:'), config.indexOf('\nnsis:'))
    expect(win).toMatch(/- target: nsis\n {6}arch: \[x64, arm64\]/)
    expect(config).toMatch(/^nsis:\n {2}buildUniversalInstaller: false$/m)
    // Without ${arch} in the name, the second installer would overwrite the first.
    expect(win).toContain('artifactName: Lucium-Setup-${version}-${arch}.${ext}')
  })

  it('makes the two macOS archives per processor and nothing universal', () => {
    expect(config).toMatch(/- target: zip\n {6}arch: \[x64, arm64\]/)
    expect(config).toMatch(/- target: dmg\n {6}arch: \[x64, arm64\]/)
    expect(config).not.toMatch(/universal/)
  })
})

// The .deb of 1.1.15 installed on a bare Ubuntu and did not start (libasound.so.2): `deb.depends` was not set, and electron-builder's own list does not
// name it. What apt resolves can only be seen on the .deb of the CI (scripts/linux-deb-libs.sh); here the list and that step are held as text.
describe('the dependencies of the .deb', () => {
  const block = /^deb:\n {2}depends:\n((?: {4}.*\n)+)/m.exec(read('electron-builder.yml'))?.[1] ?? ''
  const depends = [...block.matchAll(/^ {4}- (.+)$/gm)].map((match) => match[1] ?? '')
  const alternatives = depends.map((entry) => entry.split(' | '))
  const named = new Set(alternatives.flat())

  it('recommends the package that brings `gio`, beside what electron-builder recommends by itself', () => {
    const recommends = /^ {2}recommends:\n((?: {4}.*\n)+)/m.exec(read('electron-builder.yml'))?.[1] ?? ''
    expect(recommends).toContain('- libappindicator3-1')
    expect(recommends).toContain('- libglib2.0-bin')
  })

  it('keeps every dependency electron-builder would have given, since the list replaces its own', () => {
    const { default: FpmTarget } = createRequire(createRequire(import.meta.url).resolve('electron-builder/package.json'))('app-builder-lib/out/targets/FpmTarget.js') as {
      default: { prototype: { getDefaultDepends: (target: string) => string[] } }
    }
    const defaults = FpmTarget.prototype.getDefaultDepends('deb')
    expect(defaults.length).toBeGreaterThan(0)
    for (const name of defaults) expect(named, name).toContain(name)
  })

  // The package of each library in DT_NEEDED of the binaries of the 1.1.15 .deb (the C library and libgcc, there on every system, left out), and libdrm2.
  it('names the package of every library the binaries link against', () => {
    const linked = [
      'libasound2', 'libatk-bridge2.0-0', 'libatk1.0-0', 'libatspi2.0-0', 'libcairo2', 'libcups2', 'libdbus-1-3', 'libdrm2', 'libexpat1', 'libgbm1', 'libglib2.0-0', 'libgtk-3-0', 'libnspr4',
      'libnss3', 'libpango-1.0-0', 'libstdc++6', 'libudev1', 'libx11-6', 'libxcb1', 'libxcomposite1', 'libxdamage1', 'libxext6', 'libxfixes3', 'libxkbcommon0', 'libxrandr2'
    ]
    for (const name of linked) expect(named, name).toContain(name)
  })

  // Loaded with dlopen: not in DT_NEEDED, so neither ldd nor the CI step on bare systems sees it. This test is its only guard. Without it, and without
  // the recommended packages, Lucium crashed at start on Ubuntu 22.04 and Debian 12.
  it('names the libraries loaded at run time', () => {
    expect(named).toContain('libgl1')
  })

  // libasound2 is a virtual package on Ubuntu 24.04: for the dependency of a .deb, apt takes another provider (liboss4-salsa-asound2), so the real
  // name has to come first.
  it('offers the t64 name first and the old name second for every library Ubuntu 24.04 and Debian 13 renamed', () => {
    for (const name of ['libasound2', 'libatk-bridge2.0-0', 'libatk1.0-0', 'libatspi2.0-0', 'libcups2', 'libglib2.0-0', 'libgtk-3-0']) {
      expect(alternatives, name).toContainEqual([`${name}t64`, name])
    }
  })

  it('is tried by the CI on bare Ubuntu 22.04 and 24.04 and Debian 12 and 13, before the runner installs it', () => {
    const workflow = code(read('.github/workflows/linux.yml'))
    expect(workflow).toMatch(/for image in ubuntu:22\.04 ubuntu:24\.04 debian:12 debian:13; do/)
    expect(workflow).toMatch(/docker run --rm .*"\$image" bash \/tmp\/linux-deb-libs\.sh \/tmp\/lucium\.deb/)
    expect(workflow.indexOf('linux-deb-libs.sh')).toBeLessThan(workflow.indexOf('apt-get install -y ./dist/'))
    const script = code(read('scripts/linux-deb-libs.sh'))
    expect(script).toMatch(/^set -euo pipefail$/m)
    expect(script).toMatch(/--no-install-recommends "\$deb"/)
    expect(script).toMatch(/grep -q 'not found'/)
    expect(script).toMatch(/exit 1/)
  })
})

// The .rpm of Fedora. What dnf resolves can only be seen on a real Fedora (the "Fedora (x64)" job of linux.yml); here the list, the two files the package needs and
// that job are held as text.
describe('the .rpm', () => {
  const block = code(/^rpm:\n((?:(?: .*)?\n)+)/m.exec(code(read('electron-builder.yml')))?.[1] ?? '')
  const named = [...(/^ {2}depends:\n((?: {4}- .*\n)+)/m.exec(block)?.[1] ?? '').matchAll(/^ {4}- (.+)$/gm)].map((match) => match[1] ?? '')

  it('keeps every dependency electron-builder would have given, and names the Fedora package of every library the binaries link against', () => {
    const { default: FpmTarget } = createRequire(createRequire(import.meta.url).resolve('electron-builder/package.json'))('app-builder-lib/out/targets/FpmTarget.js') as {
      default: { prototype: { getDefaultDepends: (target: string) => string[] } }
    }
    const defaults = FpmTarget.prototype.getDefaultDepends('rpm')
    expect(defaults.length).toBeGreaterThan(0)
    const linked = ['alsa-lib', 'at-spi2-atk', 'at-spi2-core', 'atk', 'cairo', 'cups-libs', 'dbus-libs', 'expat', 'glib2', 'gtk3', 'libdrm', 'libstdc++', 'libX11', 'libxcb', 'libXcomposite', 'libXdamage', 'libXext', 'libXfixes', 'libxkbcommon', 'libXrandr', 'mesa-libgbm', 'nspr', 'nss', 'pango', 'systemd-libs']
    // libglvnd-glx is loaded with dlopen: no check of the libraries sees it.
    for (const name of [...defaults, ...linked, 'libglvnd-glx']) expect(named, name).toContain(name)
  })

  it('marks its copy as a .rpm, at the path the application reads', () => {
    expect(block).toContain('- build/linux/package-format-rpm=/opt/Lucium/resources/package-format')
    expect(read('build/linux/package-format-rpm')).toBe('rpm\n')
  })

  // Two applications on the same Electron own the same /usr/lib/.build-id links, and dnf refuses the second one.
  it('carries no build-id links, which clash with another application on the same engine', () => {
    expect(block).toMatch(/- --rpm-rpmbuild-define\n {4}- _build_id_links none\n/)
    expect(code(read('.github/workflows/linux.yml'))).toContain('/usr/lib/.build-id')
  })

  // electron-builder's own script removes /usr/bin/lucium whatever rpm says: at an upgrade it runs after the new package is installed.
  it('does not undo the new package at an upgrade', () => {
    expect(block).toContain('afterRemove: build/linux/rpm-after-remove.tpl')
    expect(read('build/linux/rpm-after-remove.tpl')).toMatch(/^if \[ "\$\{1:-0\}" -ge 1 \]; then\n {2}exit 0\nfi$/m)
  })

  it('is built by the CI on x64, then installed by dnf on a Fedora pinned by digest, started with the sandbox of Chromium on', () => {
    const workflow = code(read('.github/workflows/linux.yml'))
    expect(workflow).toMatch(/image: fedora:\d+@sha256:[0-9a-f]{64}|FEDORA_IMAGE: fedora:\d+@sha256:[0-9a-f]{64}/)
    expect(workflow).toContain('scripts/linux-rpm-check.sh')
    expect(workflow).not.toMatch(/--privileged|--cap-add/)
    const script = code(read('scripts/linux-rpm-check.sh'))
    expect(script).toMatch(/^set -euo pipefail$/m)
    expect(script).toMatch(/dnf install -y --setopt=install_weak_deps=False "\$rpm"/)
    expect(script).toMatch(/linux-ci\.sh" smoke "rpm-x64" start \/usr\/bin\/lucium/)
    expect(script).not.toMatch(/--nodeps|--no-sandbox|--skip-broken/)
  })
})

describe('the desktop entry of the Linux packages', () => {
  const linux = /^linux:\n([\s\S]*?)(?=^[a-z])/m.exec(code(read('electron-builder.yml')))?.[1] ?? ''
  const types = [...(/^ {2}mimeTypes:\n((?: {4}- .*\n)+)/m.exec(linux)?.[1] ?? '').matchAll(/- (\S+)/g)].map((match) => match[1])

  it('declares the web, the commands by address and the files macOS declares', () => {
    expect(types.toSorted()).toEqual([
      'application/pdf', 'application/x-lucium-boost', 'application/xhtml+xml', 'image/gif', 'image/jpeg', 'image/png', 'image/svg+xml', 'image/webp', 'text/html',
      'x-scheme-handler/http', 'x-scheme-handler/https', 'x-scheme-handler/lucium'
    ])
  })

  it('is read back from the built .deb by the Linux workflow', () => {
    const workflow = code(read('.github/workflows/linux.yml'))
    for (const type of types) expect(workflow, type).toContain(type)
  })
})

describe('build/installer.nsh', () => {
  const raw = read('build/installer.nsh')
  const script = raw.split('\n').filter((line) => !line.trimStart().startsWith(';')).join('\n')
  const macro = (name: string): string => new RegExp(`!macro ${name}\\n([\\s\\S]*?)!macroend`).exec(script)?.[1] ?? ''

  it('exists where electron-builder looks for it, and defines the two macros it calls', () => {
    expect(macro('customInstall')).not.toBe('')
    expect(macro('customUnInstall')).not.toBe('')
  })

  it('lists Lucium as a web browser Windows can offer for http and https, with the command that starts it', () => {
    const install = macro('customInstall')
    expect(install).toMatch(/Capabilities\\URLAssociations" "http" "\$\{LUCIUM_URL_PROGID\}"/)
    expect(install).toMatch(/Capabilities\\URLAssociations" "https" "\$\{LUCIUM_URL_PROGID\}"/)
    expect(install).toMatch(/Software\\RegisteredApplications" "\$\{PRODUCT_NAME\}" "\$\{LUCIUM_CLIENT_KEY\}\\Capabilities"/)
    // The address goes after "--" and in quotes: an address that begins with a dash is never read as a switch.
    expect(install).toContain(`'"$INSTDIR\\\${APP_EXECUTABLE_FILENAME}" -- "%1"'`.replace('\\\$', '\\$'))
  })

  // The application reads the user's choice by this ProgID and opens Settings on this name (shared/default-browser.ts): if the installer wrote another
  // one, Lucium would never see itself chosen, and the button would open Settings on no entry.
  it('registers the ProgID and the name the application looks for in the default apps of Windows', () => {
    expect(script).toContain(`!define LUCIUM_URL_PROGID "${WINDOWS_URL_PROGID}"`)
    const productName = (JSON.parse(read('package.json')) as { productName: string }).productName
    expect(WINDOWS_DEFAULT_APPS_URL.endsWith(`registeredAppUser=${productName}`)).toBe(true)
    expect(macro('customInstall')).toContain('Software\\RegisteredApplications" "${PRODUCT_NAME}"')
  })

  it('writes under the root of the install (SHELL_CONTEXT), never straight into HKLM or HKCU, and never under HKCR', () => {
    expect(script).not.toMatch(/\b(HKLM|HKCU|HKCR|HKEY_[A-Z_]+)\b/)
    const writes = script.split('\n').filter((line) => /^\s*(WriteReg|DeleteReg)/.test(line))
    expect(writes.length).toBeGreaterThan(10)
    // The client key is a define that starts with "Software\\" (the first lines of the file).
    expect(script).toContain('!define LUCIUM_CLIENT_KEY "Software\\')
    for (const line of writes) expect(line).toMatch(/SHELL_CONTEXT "(?:Software\\|\$\{LUCIUM_CLIENT_KEY\})/)
  })

  it('removes everything it wrote when the application is uninstalled or updated', () => {
    const keysOf = (text: string, command: string): string[] => [...text.matchAll(new RegExp(`${command} SHELL_CONTEXT "([^"]+)"`, 'g'))].map((match) => match[1]!)
    const written = keysOf(macro('customInstall'), 'WriteRegStr')
    const removed = macro('customUnInstall')
    const deleted = keysOf(removed, 'DeleteRegKey')
    expect(written.length).toBeGreaterThan(10)
    // Every key written is the deleted key or lies under one; the one value in a key that is not ours (RegisteredApplications) is deleted by name.
    const shared = (key: string): boolean => key === 'Software\\RegisteredApplications' || key.endsWith('\\OpenWithProgids')
    for (const key of written.filter((key) => !shared(key))) expect(deleted.some((gone) => key === gone || key.startsWith(`${gone}\\`)), key).toBe(true)
    expect(removed).toContain('DeleteRegValue SHELL_CONTEXT "Software\\RegisteredApplications" "${PRODUCT_NAME}"')
  })

  // The kinds macOS declares (CFBundleDocumentTypes): Windows offers Lucium for the same files.
  const FILES: Readonly<Record<string, readonly string[]>> = {
    LuciumHTML: ['htm', 'html', 'xhtml', 'xht'],
    LuciumPDF: ['pdf'],
    LuciumImage: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'],
    // The Tweak files: opened by the import sheet of the settings, not by a tab (see the test of their own below).
    LuciumTweak: ['lucium-boost']
  }

  it('offers Lucium for the HTML, PDF and picture files a tab shows, with the path after "--"', () => {
    const install = macro('customInstall')
    for (const [progId, extensions] of Object.entries(FILES)) {
      expect(install).toContain(`"Software\\Classes\\${progId}\\shell\\open\\command" "" '"$INSTDIR\\\${APP_EXECUTABLE_FILENAME}" -- "%1"'`)
      for (const extension of extensions) {
        expect(install, extension).toContain(`"Software\\Classes\\.${extension}\\OpenWithProgids" "${progId}" ""`)
        expect(install, extension).toContain(`Capabilities\\FileAssociations" ".${extension}" "${progId}"`)
        // What Explorer would hand over is a path Lucium opens.
        if (progId !== 'LuciumTweak') expect(localFileUrl(`C:\\Users\\jane\\a.${extension}`), extension).not.toBeNull()
        else expect(isOpenedCommunityPath(`C:\\Users\\jane\\a.${extension}`), extension).toBe(true)
      }
    }
    expect(install.match(/\\OpenWithProgids"/g)).toHaveLength(Object.values(FILES).flat().length)
    expect(install).toContain('SHChangeNotify')
  })

  it('never takes a file type over, and takes back only its own value from a shared key', () => {
    // Writing the default value of `.pdf`, or deleting its key, would change or lose what other applications put there.
    expect(script).not.toMatch(/(?:WriteReg\w+|DeleteRegKey)[^\n]*"Software\\Classes\\\.\w+"/)
    expect(script).not.toMatch(/DeleteRegKey[^\n]*OpenWithProgids/)
    const removed = macro('customUnInstall')
    for (const [progId, extensions] of Object.entries(FILES)) {
      for (const extension of extensions) expect(removed, extension).toContain(`DeleteRegValue SHELL_CONTEXT "Software\\Classes\\.${extension}\\OpenWithProgids" "${progId}"`)
    }
  })

  it('runs no program, opens no window and reads no secret', () => {
    expect(script).not.toMatch(/\b(Exec|ExecWait|ExecShell|ExecShellWait|nsExec|MessageBox|InetC|NSISdl|inetc)\b/i)
    expect(script).not.toMatch(/password|token|secret|certificate/i)
  })
})

// Electron names the profile folder (~/Library/Application Support/Lucium) and the keychain key that encrypts the cookies ("Lucium Safe
// Storage") after app.name, which is the productName of the package.json inside app.asar, else its name. electron-builder's own productName never
// reaches that package.json: the productName of package.json is what counts. Renaming the package, dropping or changing its productName (in
// package.json, under extraMetadata, or with -c.extraMetadata outside the fuse trials) would open an empty profile and lose every session.
describe('the internal name that keeps the profile and the cookie key', () => {
  const pkg = JSON.parse(read('package.json')) as Record<string, unknown>
  const config = code(read('electron-builder.yml'))
  const extraMetadata = /^extraMetadata:\n((?: {2}.*\n)+)/m.exec(`${config}\n`)?.[1] ?? ''

  it('package.json is named lucium and its productName is Lucium, the name of the profile folder', () => {
    expect(pkg.name).toBe('lucium')
    expect(pkg.productName).toBe('Lucium')
    expect(config).toMatch(/^productName: Lucium$/m)
  })

  it('electron-builder.yml writes neither a name nor a productName into the package.json of the app', () => {
    expect(extraMetadata).toContain('homepage:')
    expect(extraMetadata).not.toMatch(/^ {2}(name|productName):/m)
  })

  it('the scripts pass -c.extraMetadata only for the fuse trials, and nothing in the code renames the application', () => {
    const drm = read('scripts/package-drm.mjs')
    const uses = drm.split('\n').filter((line) => line.includes('extraMetadata') && !line.trimStart().startsWith('//'))
    expect(uses).toHaveLength(1)
    expect(uses[0]).toMatch(/trial \? \[`-c\.appId=\$\{trial\.appId\}`, `-c\.extraMetadata\.name=\$\{trial\.dataName\}`, `-c\.extraMetadata\.productName=\$\{trial\.dataName\}`\]/)
    for (const script of ['scripts/build-drm-release.sh', 'scripts/electron-upgrade.mjs', 'scripts/dev-electron.mjs']) {
      expect(read(script), script).not.toMatch(/extraMetadata|productName=/i)
    }
    expect(JSON.stringify(pkg.scripts)).not.toMatch(/extraMetadata/)
    const sources = readdirSync(fileURLToPath(new URL('../../', import.meta.url)), { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    expect(sources.length).toBeGreaterThan(100)
    for (const file of sources) expect(read(`src/${file}`), file).not.toMatch(/\bapp\.setName\(|\bapp\.name\s*=[^=]/)
  })
})

// The address of the repository is REPOSITORY_URL (src/shared/about.ts), which the application's links are made from. The files that cannot import it
// (YAML, the issue forms, the scripts' user agents) write it out: every address of a GitHub repository of the project they hold must be that one.
describe('the address of the repository', () => {
  const holders = ['electron-builder.yml', 'scripts/electron-upgrade.mjs', 'scripts/electron-watch.mjs', ...readdirSync(fileURLToPath(new URL('../../../.github/ISSUE_TEMPLATE/', import.meta.url))).map((file) => `.github/ISSUE_TEMPLATE/${file}`)]
  const own = /https:\/\/github\.com\/[\w.-]+\/lucium\b/gi

  it('is github.com/pOwn3d/Lucium, and the homepage of the package', () => {
    expect(REPOSITORY_URL).toBe('https://github.com/pOwn3d/Lucium')
    expect(code(read('electron-builder.yml'))).toMatch(new RegExp(`^ {2}homepage: ${REPOSITORY_URL.replaceAll('.', '\\.')}$`, 'm'))
  })

  it('is the only repository of the project named by the build file, the issue forms and the scripts', () => {
    let found = 0
    for (const file of holders) {
      for (const address of read(file).match(own) ?? []) {
        expect(address, file).toBe(REPOSITORY_URL)
        found += 1
      }
    }
    expect(found).toBeGreaterThanOrEqual(10)
  })
})

// The Tweak file (`.lucium-boost`) on Linux: the .deb and the .rpm install the definition of its type, which the desktop entry names.
describe('the Tweak file type of the Linux packages', () => {
  const xml = read('build/linux/lucium-boost.xml')
  const config = code(read('electron-builder.yml'))

  it('is defined by a mime file that both packages install under /usr/share/mime/packages', () => {
    expect(xml).toContain('<mime-type type="application/x-lucium-boost">')
    expect(xml).toContain('<glob pattern="*.lucium-boost"/>')
    expect(config.match(/- build\/linux\/lucium-boost\.xml=\/usr\/share\/mime\/packages\/lucium-boost\.xml/g)).toHaveLength(2)
  })
})
