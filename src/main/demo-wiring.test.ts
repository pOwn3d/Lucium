// The demonstration mode is wired in files that need Electron to run (index.ts, the two IPC files): these checks read them, as chromium-switches.test.ts does, to hold what the
// unit tests of shared/demo-state.ts cannot see: that a refusal ends the launch, that the network is closed and the services that call out are not started, and that the
// real services answer first only when the demonstration is off.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import config from '../../electron.vite.config'
import { isDemoBuild } from './shell/demo-build'

const source = (file: string): string => readFileSync(join(__dirname, file), 'utf8')

describe('the wiring of --demo-state', () => {
  const index = source('index.ts')

  it('ends the launch of a refused flag, takes no lock, and decides from the real data folder and the temporary folder', () => {
    expect(index).toContain("if (demoLaunch.kind === 'refused') console.error(")
    expect(index).toContain("if (smoke || demoLaunch.kind === 'refused') app.exit(1)")
    expect(index).toContain("demoLaunch.kind !== 'refused' && (demo ? true : isPrimaryInstance(")
    expect(index).toMatch(/demoLaunchOf\(\{[^}]*userData: realPathOf\(app\.getPath\('userData'\)\)[^}]*tempRoot: realPathOf\(tmpdir\(\)\)/)
  })

  it('tells the decision whether this is a published version: built, and not built for the captures', () => {
    expect(index).toContain('published: isBuiltApp() && !isDemoBuild() })')
  })

  it('closes the network and the keychain before anything starts, only for a demonstration', () => {
    const block = /if \(demo\) \{\n([\s\S]*?)\n\}/.exec(index)?.[1] ?? ''
    expect(block).toContain('startDemo(demo)')
    expect(block).toContain("app.commandLine.appendSwitch('use-mock-keychain')")
    expect(block).toContain("app.commandLine.appendSwitch('host-resolver-rules', DEMO_HOST_RULES)")
    expect(index.match(/host-resolver-rules/g)).toHaveLength(1)
  })

  it('starts neither the module of the DRM, nor the check for updates, nor the welcome, and keeps its downloads in the temporary profile', () => {
    expect(index).toContain('if (!smoke && !demo && !protectedVideosOff()) void installWidevine(')
    expect(index).toContain('if ((!smoke || measuring) && !demo)\n    gateAutoUpdate(')
    expect(index).toContain('if (!smoke && !demo) {\n      scheduleLaunchSheet(')
    expect(index).toContain("if (smoke || demo) app.setPath('downloads'")
  })

  it('lets the real vault and the real import answer only when the demonstration does not', () => {
    const passwords = source('shell/password-ipc.ts')
    const answered = 'const demo = request ? demoPasswordsAnswer(request) : null\n    if (demo) return demo'
    expect(passwords).toContain(answered)
    expect(passwords.indexOf(answered)).toBeLessThan(passwords.indexOf('service.handle('))
    const features = source('shell/feature-ipc.ts')
    for (const channel of ['importRun', 'importPreview', 'importCommit', 'importUndo', 'firstLaunchPreview', 'firstLaunchConfirm']) {
      expect(features, channel).toMatch(new RegExp(`Channel\\.${channel}\\) \\? \\(demoImportAnswer\\('(preview|commit|undo|refuse)', raw\\) \\?\\? `))
    }
    expect(features).toContain('demoImportSourcesAnswer() ?? listImportSources(')
  })
})

describe('the build for the captures', () => {
  const defined = (): unknown => (config as (env: { mode: string; command: 'build' }) => { main: { define: Record<string, string> } })({ mode: 'production', command: 'build' }).main.define['__LUCIUM_DEMO_BUILD__']

  afterEach(() => vi.unstubAllEnvs())

  it('is off unless LUCIUM_DEMO_BUILD=1 is asked for, so that a published build refuses the switch', () => {
    for (const value of [undefined, '', '0', 'true']) {
      vi.stubEnv('LUCIUM_DEMO_BUILD', value)
      expect(defined(), String(value)).toBe('false')
    }
    vi.stubEnv('LUCIUM_DEMO_BUILD', '1')
    expect(defined()).toBe('true')
    expect(isDemoBuild()).toBe(false)
  })

  it('cannot be made with an update feed, which every published build carries', () => {
    vi.stubEnv('LUCIUM_DEMO_BUILD', '1')
    for (const name of ['MAIN_VITE_UPDATE_FEED', 'MAIN_VITE_UPDATE_FEED_TEST']) {
      vi.stubEnv(name, 'https://updates.example/feed.json')
      expect(defined, name).toThrow(/never published/)
      vi.stubEnv(name, undefined)
    }
  })
})
