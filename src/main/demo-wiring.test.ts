// The demonstration mode is wired in files that need Electron to run (index.ts, the two IPC files): these checks read them, as chromium-switches.test.ts does, to hold what the
// unit tests of shared/demo-state.ts cannot see: that a refusal ends the launch, that the network is closed and the services that call out are not started, and that the
// real services answer first only when the demonstration is off.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = (file: string): string => readFileSync(join(__dirname, file), 'utf8')

describe('the wiring of --demo-state', () => {
  const index = source('index.ts')

  it('ends the launch of a refused flag, takes no lock, and decides from the real data folder and the temporary folder', () => {
    expect(index).toContain("if (demoLaunch.kind === 'refused') console.error(")
    expect(index).toContain("if (smoke || demoLaunch.kind === 'refused') app.exit(1)")
    expect(index).toContain("demoLaunch.kind !== 'refused' && (demo ? true : isPrimaryInstance(")
    expect(index).toMatch(/demoLaunchOf\(\{[^}]*userData: realPathOf\(app\.getPath\('userData'\)\)[^}]*tempRoot: realPathOf\(tmpdir\(\)\)/)
  })

  it('closes the network and the keychain before anything starts, only for a demonstration', () => {
    const block = /if \(demo\) \{\n([\s\S]*?)\n\}/.exec(index)?.[1] ?? ''
    expect(block).toContain('startDemo(demo)')
    expect(block).toContain("app.commandLine.appendSwitch('use-mock-keychain')")
    expect(block).toContain("app.commandLine.appendSwitch('host-resolver-rules', DEMO_HOST_RULES)")
    expect(index.match(/host-resolver-rules/g)).toHaveLength(1)
  })

  it('starts neither the module of the DRM, nor the check for updates, nor the welcome, and keeps its downloads in the temporary profile', () => {
    expect(index).toContain('if (!smoke && !demo) void installWidevine(')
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
