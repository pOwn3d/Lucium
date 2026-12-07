// What no system but macOS offers: the table, the counts and resets, the guided questions, the cards of « Découvrir » and the look.
import { describe, expect, it } from 'vitest'
import { discoverEntriesFor } from './discover'
import { defaultSettings, type Settings } from './model'
import { allModifiedKeys, categoryResetPlan } from './settings-catalog'
import { guideQuestionsOf } from './settings-guide'
import { SETTING_NEEDS, settingShown } from './settings-platform'
import { drawnLook, isTranslucent } from './window-look'

const keys = Object.keys(SETTING_NEEDS)
const CARDS = ['app-icon', 'glass-effect']
const changed: Settings = {
  ...defaultSettings(),
  windowVibrancy: 'sidebar',
  sidebarOpacity: 60,
  raiseAllWindows: false,
  appIcon: 'sombre',
  dockUnreadBadge: true,
  passwordTouchIdOnFill: true,
  lockTouchId: false,
  translateSystemEngine: false,
  openWithMemory: true,
  openWithApps: { pdf: '/Applications/Preview.app' }
}

describe.each(['win32', 'linux'])('settings without effect on %s', (platform) => {
  it('shows none of them', () => {
    expect(keys.filter((key) => settingShown(key, platform))).toEqual([])
  })

  it('counts and resets only what has a row', () => {
    expect(allModifiedKeys(changed, undefined, platform).filter((key) => keys.includes(key))).toEqual([])
    expect(categoryResetPlan('appearance', changed, undefined, platform)).toBeNull()
  })

  it('asks the translation without offering the one of the system, and does not write its switch', () => {
    const question = guideQuestionsOf('all', platform).find((one) => one.id === 'traduction')!
    expect(question.answers.map((answer) => answer.id)).toEqual(['modeles', 'non'])
    expect(question.answers[0]).toMatchObject({ recommended: true, patch: { translateLocal: true } })
    expect(question.answers[0]!.patch).not.toHaveProperty('translateSystemEngine')
  })

  it('has no card of « Découvrir » about a setting that does nothing there', () => {
    const ids = discoverEntriesFor(platform).map((entry) => entry.id)
    for (const card of CARDS) expect(ids, card).not.toContain(card)
  })

  it('offers the badge of the unread pages, which works there too', () => {
    expect(settingShown('dockUnreadBadge', platform)).toBe(true)
    expect(discoverEntriesFor(platform).map((entry) => entry.id)).toContain('registry-dock-badge')
  })

  it('draws an opaque window whatever material the state holds', () => {
    expect(isTranslucent(drawnLook(changed, platform))).toBe(false)
  })
})

describe.each(['darwin', undefined])('on macOS (platform %s)', (platform) => {
  it('keeps every row, count, answer, card and the glass', () => {
    expect(keys.filter((key) => !settingShown(key, platform))).toEqual([])
    expect(allModifiedKeys(changed, undefined, platform)).toEqual(allModifiedKeys(changed))
    expect(guideQuestionsOf('all', platform).find((one) => one.id === 'traduction')!.answers.map((answer) => answer.id)).toEqual(['macos', 'modeles', 'non'])
    expect(discoverEntriesFor(platform ?? 'darwin').map((entry) => entry.id)).toEqual(expect.arrayContaining(CARDS))
    expect(drawnLook(changed, platform)).toBe(changed)
  })
})
