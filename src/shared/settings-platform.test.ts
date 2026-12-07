// What no system but macOS offers: the table, the counts and resets, the guided questions, the cards of « Découvrir » and the look.
import { describe, expect, it } from 'vitest'
import { discoverEntriesFor } from './discover'
import { defaultSettings, type Settings } from './model'
import { allModifiedKeys, categoryResetPlan } from './settings-catalog'
import { guideQuestionsOf } from './settings-guide'
import { SETTING_NEEDS, settingShown } from './settings-platform'
import { drawnLook, isTranslucent } from './window-look'

const keys = Object.keys(SETTING_NEEDS)
const changed: Settings = {
  ...defaultSettings(),
  windowVibrancy: 'sidebar',
  sidebarOpacity: 60,
  raiseAllWindows: false,
  appIcon: 'sombre',
  passwordTouchIdOnFill: true,
  lockTouchId: false,
  translateSystemEngine: false,
  openWithMemory: true,
  openWithApps: { pdf: '/Applications/Preview.app' }
}

describe.each(['win32', 'linux'])('settings without effect on %s', (platform) => {
  it('shows none of them', () => {
    expect(keys.filter((key) => settingShown(key, defaultSettings(), platform))).toEqual([])
  })

  it('keeps « Touch ID à chaque remplissage » while it is on, so that it can be turned off', () => {
    expect(settingShown('passwordTouchIdOnFill', { passwordTouchIdOnFill: true }, platform)).toBe(true)
    expect(settingShown('passwordTouchIdOnFill', { passwordTouchIdOnFill: false }, platform)).toBe(false)
  })

  it('counts and resets only what has a row', () => {
    expect(allModifiedKeys(changed, undefined, platform).filter((key) => keys.includes(key))).toEqual(['passwordTouchIdOnFill'])
    expect(categoryResetPlan('appearance', changed, undefined, platform)).toBeNull()
  })

  it('asks the translation without offering the one of the system, and does not write its switch', () => {
    const question = guideQuestionsOf('all', platform).find((one) => one.id === 'traduction')!
    expect(question.answers.map((answer) => answer.id)).toEqual(['modeles', 'non'])
    expect(question.answers[0]).toMatchObject({ recommended: true, patch: { translateLocal: true } })
    expect(question.answers[0]!.patch).not.toHaveProperty('translateSystemEngine')
  })

  it('has no card about the icon of the application', () => {
    expect(discoverEntriesFor(platform).map((entry) => entry.id)).not.toContain('app-icon')
  })

  it('draws an opaque window whatever material the state holds', () => {
    expect(isTranslucent(drawnLook(changed, platform))).toBe(false)
  })
})

describe.each(['darwin', undefined])('on macOS (platform %s)', (platform) => {
  it('keeps every row, count, answer, card and the glass', () => {
    expect(keys.filter((key) => !settingShown(key, defaultSettings(), platform))).toEqual([])
    expect(allModifiedKeys(changed, undefined, platform)).toEqual(allModifiedKeys(changed))
    expect(guideQuestionsOf('all', platform).find((one) => one.id === 'traduction')!.answers.map((answer) => answer.id)).toEqual(['macos', 'modeles', 'non'])
    expect(discoverEntriesFor(platform ?? 'darwin').map((entry) => entry.id)).toContain('app-icon')
    expect(drawnLook(changed, platform)).toBe(changed)
  })
})
