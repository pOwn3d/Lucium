import { describe, expect, it } from 'vitest'
import { desktopEntryName } from './desktop-entry'

const entry = (...lines: string[]): string => ['[Desktop Entry]', ...lines, ''].join('\n')

describe('desktopEntryName', () => {
  it('reads the unlocalized name of the main group, not a translation nor the name of an action', () => {
    const text = ['# comment', '[Desktop Entry]', 'Name[fr]=Navigateur Navigo', 'Name = Navigo', '[Desktop Action new-window]', 'Name=New Window', ''].join('\r\n')
    expect(desktopEntryName(text, 80)).toBe('Navigo')
  })

  it('gives no name without a Name in the main group', () => {
    expect(desktopEntryName(entry('Name[fr]=Navigo', 'Exec=navigo'), 80)).toBeNull()
    expect(desktopEntryName('Name=Navigo\n[Desktop Action x]\nName=Window', 80)).toBeNull()
    expect(desktopEntryName(entry('Name=   '), 80)).toBeNull()
  })

  it('gives no name for an entry hidden from the menus, wherever the line is', () => {
    expect(desktopEntryName(entry('Name=Navigo', 'NoDisplay=true'), 80)).toBeNull()
    expect(desktopEntryName(entry('Hidden=true', 'Name=Navigo'), 80)).toBeNull()
    expect(desktopEntryName(entry('Name=Navigo', 'NoDisplay=false'), 80)).toBe('Navigo')
  })

  it('refuses a name of several lines', () => {
    expect(desktopEntryName(entry('Name=Navigo\\nsecond line'), 80)).toBeNull()
  })

  it('keeps the name on one line and of a bounded length', () => {
    const name = desktopEntryName(entry(`Name=Navi\u0007go\\tX ${'y'.repeat(200)}`), 80)!
    expect(name.startsWith('Navi go X ')).toBe(true)
    expect(name).toHaveLength(80)
  })
})
