// SPEC § 20.1: what floats over a window (command bar, sheets, popovers, menus, site panel) is of the window's appearance: its space's when the space
// forces one, else the application's. Only the Settings window follows the application alone.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { windowScheme } from './card-scheme'

const src = (name: string): string => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8')

describe('the scheme of a floating surface', () => {
  it('follows the space when it forces an appearance, whatever the application is', () => {
    expect(windowScheme({ systemDark: false, theme: { appearance: 'dark' }, search: '' })).toBe('dark')
    expect(windowScheme({ systemDark: true, theme: { appearance: 'light' }, search: '' })).toBe('light')
  })
  it('follows the application when the space is automatic or absent', () => {
    expect(windowScheme({ systemDark: true, theme: { appearance: 'auto' }, search: '' })).toBe('dark')
    expect(windowScheme({ systemDark: false, theme: undefined, search: '' })).toBe('light')
  })
  it('keeps the dark identity of a private window', () => {
    expect(windowScheme({ systemDark: false, theme: { appearance: 'light' }, search: '?private' })).toBe('dark')
  })

  it('the layer of panels and the drawn menu say the scheme of their window on the root', () => {
    expect(src('OverlayHost.tsx')).toContain('useWindowScheme()')
    expect(src('drawn-menu.tsx')).toContain('useWindowScheme()')
    expect(src('messages.tsx')).toContain('useWindowScheme()')
    expect(src('card-scheme.ts')).toContain('document.documentElement.dataset.theme = scheme')
    expect(src('tokens.css')).toMatch(/\[data-theme='dark'\][^{]*\{\s*color-scheme: dark/)
  })
  it('the card of a hovered tab, a view of its own, says it too', () => {
    expect(src('tab-card.tsx')).toContain('useWindowScheme()')
  })
  it('the Settings window does not follow a space', () => {
    expect(src('settings.tsx')).not.toContain('useWindowScheme')
    expect(src('settings.tsx')).not.toContain('useCardScheme')
  })

  it('"Personnaliser l\'espace" draws no Esc key cap in its foot, and says Esc in the tooltip of « Terminé »', () => {
    const sheet = src('SpaceCustomize.tsx')
    expect(sheet).not.toContain('tk-kbd')
    expect(sheet).toContain("title: t('space-customize.termine-echap')")
  })
})
