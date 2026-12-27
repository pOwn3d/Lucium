// Signs a local trial copy with an « Apple Development » identity, so that the keychain asks once and not after every build
// (docs/essai-trousseau.md). macOS only; run it after the build and before the first launch.
//
//   LUCIUM_TRIAL_SIGN_IDENTITY="Apple Development: … (XXXXXXXXXX)" node scripts/sign-trial-copy.mjs "<folder>/Lucium Essai.app"
//
// Exit code: 0 signed, 1 refused or failed (nothing is signed when it is refused).
import { spawnSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'

process.removeAllListeners('warning')
const { TRIAL_IDENTITY_VAR, signTrialCopy } = await import('../src/main/trial-signing.ts')

const result = signTrialCopy(
  {
    run: (command, args) => {
      const ran = spawnSync(command, args, { encoding: 'utf8' })
      return { status: ran.status, stdout: ran.stdout ?? '', stderr: ran.stderr || (ran.error?.message ?? '') }
    },
    realpath: (path) => realpathSync(path),
    read: (path) => readFileSync(path)
  },
  process.argv[2],
  process.env[TRIAL_IDENTITY_VAR]
)
if (!result.ok) {
  console.error(`sign-trial-copy: ${result.message}`)
  process.exit(1)
}
console.log(`sign-trial-copy: ${result.app}`)
console.log(`sign-trial-copy: ${result.requirement}`)
