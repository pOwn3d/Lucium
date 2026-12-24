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

// Reload, Extensions and Site info have no entry in the ⋯ menu (main/shell/context-menu-toolbar.ts): the sheet must not promise that every command stays there.
describe('the introduction of the sheet', () => {
  it.each([
    ['fr', /toutes les commandes/i, /pas toutes/i],
    ['en', /every command/i, /not all/i],
    ['es', /todos los comandos/i, /no todos/i]
  ] as const)('does not promise every command in the ⋯ menu (%s)', (language, promise, limit) => {
    setLanguage(language)
    const intro = t('toolbar-layout.intro')
    expect(intro).toContain('⋯')
    expect(intro).not.toMatch(promise)
    expect(intro).toMatch(limit)
  })
})
