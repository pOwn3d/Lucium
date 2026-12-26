import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { shortMenu } from './app-menu-short'
import type { Template } from './drawn-context-menu'

const item = (key: Parameters<typeof t>[0], extra: Record<string, unknown> = {}): Template => ({ label: t(key), click: vi.fn(), ...extra }) as unknown as Template
const whole = [
  { label: 'Fichier', submenu: [item('menu.nouvel-onglet'), item('menu.nouvelle-fenetre')] },
  { label: 'Édition', submenu: [{ label: 'Rechercher', submenu: [item('menu.rechercher-2')] }] },
  { label: t('menu.aide'), submenu: [{ label: 'Raccourcis' }] }
] as unknown as Template[]

describe('the menu of the button ☰', () => {
  it('gives the everyday commands first, the very entries of the menu, then every menu under « Tous les menus »', () => {
    const short = shortMenu(whole)
    expect(short.map((entry) => entry.label ?? entry.type)).toEqual([t('menu.nouvel-onglet'), t('menu.nouvelle-fenetre'), 'separator', t('menu.rechercher-2'), 'separator', t('menu.tous-les-menus'), 'separator', t('menu.aide')])
    expect(short[0]).toBe((whole[0]!.submenu as Template[])[0])
    expect(short.find((entry) => entry.label === t('menu.tous-les-menus'))!.submenu).toBe(whole)
  })

  it('leaves the bar as it is when none of the commands is in it', () => {
    const other = [{ label: 'X', submenu: [] }] as unknown as Template[]
    expect(shortMenu(other)).toBe(other)
  })
})
