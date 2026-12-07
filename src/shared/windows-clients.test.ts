import { describe, expect, it } from 'vitest'
import { startMenuExecutables } from './windows-clients'

const command = (value: string, key = 'shell\\open\\command'): string => `[HKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet\\X\\${key}]\r\n@=${value}\r\n`

describe('startMenuExecutables', () => {
  it('takes the executable of each open command, quoted or not, with its arguments left out', () => {
    const text = command('"\\"C:\\\\Users\\\\Léa\\\\a.exe\\" --flag"') + command('"D:\\\\Program Files\\\\b.exe -url"')
    expect(startMenuExecutables(text)).toEqual(['C:\\Users\\Léa\\a.exe', 'D:\\Program Files\\b.exe'])
  })

  it('ignores other keys, other types, and anything that is not a local executable', () => {
    const text = [
      command('"C:\\\\icon.exe"', 'DefaultIcon'),
      command('hex(2):43,00'),
      command('"\\"\\\\\\\\server\\\\share\\\\c.exe\\""'),
      command('"c.exe"'),
      command('"C:\\\\script.bat"')
    ].join('')
    expect(startMenuExecutables(text)).toEqual([])
  })
})
