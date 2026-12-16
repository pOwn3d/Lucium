// The signature and the checks of a build that serves passkeys with Touch ID (docs/cles-d-acces.md): the rights go to the main executable alone, and
// only a profile that authorizes them is accepted. The scripts are read as text: they sign with the maintainer's identity, so none is run here.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { APP_PROFILE_PLACE, ENTITLEMENTS_DRM, ENTITLEMENTS_HELPER, ENTITLEMENTS_WEBAUTHN, appProfilePath, entitlementsFor, grantedEntitlements } from './mac-sign-order'
import { appProfileCheck, certificateFingerprint, identityFingerprints, plistValues, restrictedRightsProblems } from './verify-app'

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8')
const TEAM = 'ABCDE12345'
const NOW = new Date('2026-12-16T00:00:00Z')
const TEMPLATE = read(ENTITLEMENTS_WEBAUTHN)
const APP = '/x/Lucium.app'
const helper = (kind: string) => `${APP}/Contents/Frameworks/Lucium Helper${kind}.app`

const CERTIFICATE = Buffer.from('certificate of the build')
const SIGNERS = [certificateFingerprint(CERTIFICATE)]

const profile = (change: { application?: string; group?: string; certificates?: Buffer[] } = {}) =>
  Buffer.from(
    `junk<?xml version="1.0"?><plist version="1.0"><dict><key>TeamIdentifier</key><array><string>${TEAM}</string></array>` +
      `<key>Entitlements</key><dict><key>com.apple.application-identifier</key><string>${change.application ?? `${TEAM}.app.lucium.browser`}</string>` +
      `<key>keychain-access-groups</key><array><string>${change.group ?? `${TEAM}.*`}</string></array></dict>` +
      `<key>DeveloperCertificates</key><array>${(change.certificates ?? [CERTIFICATE]).map((der) => `<data>${der.toString('base64')}</data>`).join('')}</array>` +
      '<key>ExpirationDate</key><date>2040-01-01T00:00:00Z</date><key>ProvisionsAllDevices</key><true/></dict></plist>junk',
    'latin1'
  )

describe('the entitlements of a build with passkeys', () => {
  it('go to the application and its executable alone: no helper has a profile', () => {
    for (const main of [APP, `${APP}/Contents/MacOS/Lucium`]) expect(entitlementsFor(APP, main, true)).toBe(ENTITLEMENTS_WEBAUTHN)
    for (const kind of ['', ' (Plugin)']) expect(entitlementsFor(APP, helper(kind), true)).toBe(ENTITLEMENTS_DRM)
    for (const kind of [' (GPU)', ' (Renderer)']) expect(entitlementsFor(APP, helper(kind), true)).toBe(ENTITLEMENTS_HELPER)
    expect(entitlementsFor(APP, APP)).toBe(ENTITLEMENTS_DRM)
  })

  it('are those of the DRM build and the three the profile authorizes', () => {
    expect(grantedEntitlements(TEMPLATE)).toEqual(grantedEntitlements(read(ENTITLEMENTS_DRM)))
    expect(Object.fromEntries(Object.entries(plistValues(TEMPLATE)).filter(([, value]) => value !== true))).toEqual({
      'com.apple.application-identifier': '__TEAM_ID__.app.lucium.browser',
      'com.apple.developer.team-identifier': '__TEAM_ID__',
      'keychain-access-groups': ['__TEAM_ID__.app.lucium.browser.webauthn']
    })
    for (const plist of [ENTITLEMENTS_DRM, ENTITLEMENTS_HELPER]) expect(restrictedRightsProblems(plistValues(read(plist)), null)).toEqual([])
  })
})

describe('appProfileCheck', () => {
  it('accepts the profile of the application and gives the access group to build in', () => {
    const check = appProfileCheck(profile(), TEMPLATE, TEAM, NOW, SIGNERS)
    expect(check.problems).toEqual([])
    expect(check.accessGroup).toBe(`${TEAM}.app.lucium.browser.webauthn`)
    expect(check.xml).not.toContain('__TEAM_ID__')
  })

  it('refuses the profile of the keychain service, a profile without the group, and a file that is none', () => {
    expect(appProfileCheck(profile({ application: `${TEAM}.app.lucium.browser.keychain` }), TEMPLATE, TEAM, NOW, SIGNERS).problems.join()).toMatch(/the application is ABCDE12345\.app\.lucium\.browser$/)
    expect(appProfileCheck(profile({ group: `${TEAM}.app.lucium.browser.vault` }), TEMPLATE, TEAM, NOW, SIGNERS).problems.join()).toMatch(/does not grant the keychain access group/)
    expect(appProfileCheck(Buffer.from('nothing'), TEMPLATE, TEAM, NOW, SIGNERS).problems).toEqual(['it holds no property list'])
  })
})

describe('the certificate the profile was made for', () => {
  const problems = (certificates: Buffer[], signers: string[]) => appProfileCheck(profile({ certificates }), TEMPLATE, TEAM, NOW, signers).problems.join()

  it('refuses the profile of an earlier certificate, a profile that lists none, and a signer nobody can read', () => {
    expect(problems([Buffer.from('an earlier certificate')], SIGNERS)).toMatch(/not made for the certificate that signs/)
    expect(problems([], SIGNERS)).toMatch(/lists no certificate/)
    expect(problems([CERTIFICATE], [])).toMatch(/cannot be read/)
    // Two identities of the same name: whichever signs has to be covered.
    expect(problems([CERTIFICATE], [...SIGNERS, 'A'.repeat(40)])).toMatch(/not made for/)
    expect(problems([Buffer.from('an earlier certificate'), CERTIFICATE], SIGNERS)).toBe('')
  })

  it('reads the certificates of one identity by its whole name in the listing of the keychain', () => {
    const name = `Developer ID Application: Example (${TEAM})`
    const listing = `  1) ${'A'.repeat(40)} "${name}"\n  2) ${'B'.repeat(40)} "Apple Development: Example (${TEAM})"\n  3) ${'C'.repeat(40)} "${name}"\n     3 valid identities found\n`
    expect(identityFingerprints(listing, name)).toEqual(['A'.repeat(40), 'C'.repeat(40)])
    expect(identityFingerprints(listing, 'Developer ID Application')).toEqual([])
  })
})

describe('where the build takes the profile from', () => {
  const usual = `/home/x/${APP_PROFILE_PLACE}`

  it('takes the one of the usual place without a variable to export, and the one of the variable over it', () => {
    expect(appProfilePath({}, '/home/x', (path) => path === usual)).toBe(usual)
    expect(appProfilePath({ LUCIUM_APP_PROFILE: '' }, '/home/x', () => true)).toBe(usual)
    expect(appProfilePath({ LUCIUM_APP_PROFILE: '/elsewhere' }, '/home/x', () => true)).toBe('/elsewhere')
    expect(appProfilePath({}, '/home/x', () => false)).toBeUndefined()
    expect(APP_PROFILE_PLACE).toBe('Library/Application Support/lucium-secrets/Lucium_App_Developer_ID.provisionprofile')
  })
})

describe('scripts/package-drm.mjs and passkeys', () => {
  const script = read('scripts/package-drm.mjs')

  it('takes them only for the signed application under its own identifier, and refuses a profile that cannot carry them', () => {
    expect(script).toContain('if (appProfile && wantApple && asLucium && !trial) {')
    expect(script).toContain('if (passkeys.problems.length > 0) fail(')
  })

  it('finds the profile by itself, checks it against the certificate that signs, and says when a signed build has none', () => {
    expect(script).toContain('const appProfile = appProfilePath(process.env, homedir(), existsSync)')
    expect(script).toContain('team, new Date(), signers)')
    expect(script).toContain('} else if (wantApple && asLucium && !trial) {')
    expect(script).toContain('NO PASSKEYS WITH TOUCH ID')
    const release = read('scripts/build-drm-release.sh')
    expect(release).toContain('if [ -f "$APP/Contents/embedded.provisionprofile" ]; then')
    expect(release).toContain(`NO PASSKEYS WITH TOUCH ID in this build: no provisioning profile. Put it at ~/${APP_PROFILE_PLACE}`)
  })

  it('stops on a piece signed with restricted rights it should not have, or without the ones it should', () => {
    expect(script).toContain("const restricted = restrictedRightsProblems(plistValues(shown.stdout ?? ''), plist === ENTITLEMENTS_WEBAUTHN ? (passkeys?.wanted ?? null) : null)")
    expect(script).toContain('if (restricted.length > 0) fail(')
  })

  it('tells the application the group only with the profile, and embeds the profile before any signature', () => {
    expect(script).toContain("MAIN_VITE_WEBAUTHN_GROUP: passkeys?.accessGroup ?? ''")
    const embedded = script.indexOf("if (passkeys) run('ditto', [appProfile, join(app, 'Contents', 'embedded.provisionprofile')])")
    expect(embedded).toBeGreaterThan(-1)
    expect(embedded).toBeLessThan(script.indexOf("'sign-pkg'"))
    expect(embedded).toBeLessThan(script.indexOf('const sign = (target) =>'))
  })
})
