// The signature and the checks of a build that serves passkeys with Touch ID (docs/cles-d-acces.md): the rights go to the main executable alone, and
// only a profile that authorizes them is accepted. The scripts are read as text: they sign with the maintainer's identity, so none is run here.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ENTITLEMENTS_DRM, ENTITLEMENTS_HELPER, ENTITLEMENTS_WEBAUTHN, entitlementsFor, grantedEntitlements } from './mac-sign-order'
import { appProfileCheck, plistValues, restrictedRightsProblems } from './verify-app'

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8')
const TEAM = 'ABCDE12345'
const NOW = new Date('2026-12-16T00:00:00Z')
const TEMPLATE = read(ENTITLEMENTS_WEBAUTHN)
const APP = '/x/Lucium.app'
const helper = (kind: string) => `${APP}/Contents/Frameworks/Lucium Helper${kind}.app`

const profile = (change: { application?: string; group?: string } = {}) =>
  Buffer.from(
    `junk<?xml version="1.0"?><plist version="1.0"><dict><key>TeamIdentifier</key><array><string>${TEAM}</string></array>` +
      `<key>Entitlements</key><dict><key>com.apple.application-identifier</key><string>${change.application ?? `${TEAM}.app.lucium.browser`}</string>` +
      `<key>keychain-access-groups</key><array><string>${change.group ?? `${TEAM}.*`}</string></array></dict>` +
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
    const check = appProfileCheck(profile(), TEMPLATE, TEAM, NOW)
    expect(check.problems).toEqual([])
    expect(check.accessGroup).toBe(`${TEAM}.app.lucium.browser.webauthn`)
    expect(check.xml).not.toContain('__TEAM_ID__')
  })

  it('refuses the profile of the keychain service, a profile without the group, and a file that is none', () => {
    expect(appProfileCheck(profile({ application: `${TEAM}.app.lucium.browser.keychain` }), TEMPLATE, TEAM, NOW).problems.join()).toMatch(/the application is ABCDE12345\.app\.lucium\.browser$/)
    expect(appProfileCheck(profile({ group: `${TEAM}.app.lucium.browser.vault` }), TEMPLATE, TEAM, NOW).problems.join()).toMatch(/does not grant the keychain access group/)
    expect(appProfileCheck(Buffer.from('nothing'), TEMPLATE, TEAM, NOW).problems).toEqual(['it holds no property list'])
  })
})

describe('scripts/package-drm.mjs and passkeys', () => {
  const script = read('scripts/package-drm.mjs')

  it('takes them only for the signed application under its own identifier, and refuses a profile that cannot carry them', () => {
    expect(script).toContain('if (appProfile && wantApple && asLucium && !trial) {')
    expect(script).toContain('if (passkeys.problems.length > 0) fail(')
  })

  it('tells the application the group only with the profile, and embeds the profile before any signature', () => {
    expect(script).toContain("MAIN_VITE_WEBAUTHN_GROUP: passkeys?.accessGroup ?? ''")
    const embedded = script.indexOf("if (passkeys) run('ditto', [appProfile, join(app, 'Contents', 'embedded.provisionprofile')])")
    expect(embedded).toBeGreaterThan(-1)
    expect(embedded).toBeLessThan(script.indexOf("'sign-pkg'"))
    expect(embedded).toBeLessThan(script.indexOf('const sign = (target) =>'))
  })
})
