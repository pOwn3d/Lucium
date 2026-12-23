import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { defaultToolbarLayout, MOVABLE_SLOTS, showButton } from '@shared/toolbar-layout'
import { buttonName, dragAnnouncement } from './toolbar-words'

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {} })
  setLanguage('fr')
})

describe('the names of the buttons of the toolbar', () => {
  it('gives every movable button a name of its own, said with its place', () => {
    const all = { ...defaultToolbarLayout(), hidden: [] }
    const names = MOVABLE_SLOTS.map((slot) => buttonName(slot))
    expect(names.every((name) => typeof name === 'string' && name.length > 0)).toBe(true)
    expect(new Set(names).size).toBe(MOVABLE_SLOTS.length)
    for (const slot of MOVABLE_SLOTS) expect(dragAnnouncement('dropped', all, slot), slot).toContain(buttonName(slot))
  })

  it('says of a hidden button that the move was cancelled, not a position', () => {
    const hidden = showButton(defaultToolbarLayout(), 'capture', false)
    expect(dragAnnouncement('removed', hidden, 'capture')).toBe(t('toolbar-drag.removed-menu', { name: buttonName('capture') }))
    expect(dragAnnouncement('removed', showButton(defaultToolbarLayout(), 'reload', false), 'reload')).toBe(t('toolbar-drag.removed', { name: buttonName('reload') }))
  })
})
