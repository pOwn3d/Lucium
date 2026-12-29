import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Task } from 'electron'
import { setLanguage } from '@shared/i18n'
import { launcherWindowFromArgv } from '@shared/launch-flags'
import { taskbarTasksKeeper, type TaskbarPorts } from './taskbar-tasks'

const PROGRAM = 'C:\\Program Files\\Lucium\\Lucium.exe'

function keeper(ports: Partial<TaskbarPorts> = {}) {
  const given: Task[][] = []
  const give = taskbarTasksKeeper({ platform: 'win32', packaged: true, program: PROGRAM, setUserTasks: (tasks) => given.push(tasks) > 0, ...ports })
  return { give, given }
}

afterEach(() => setLanguage('fr'))

describe('the tasks of the Windows taskbar', () => {
  it('are a new window and a new private window, each started with a switch the running instance reads', () => {
    setLanguage('fr')
    const { give, given } = keeper()
    give(false)
    expect(given[0]!.map((task) => task.title)).toEqual(['Nouvelle fenêtre', 'Nouvelle fenêtre privée'])
    expect(given[0]!.map((task) => launcherWindowFromArgv([task.program, task.arguments], true))).toEqual(['new', 'private'])
    expect(given[0]!.every((task) => task.program === PROGRAM)).toBe(true)
  })

  it('go away while Lucium is locked and come back after, and follow the language; nothing is given twice', () => {
    setLanguage('fr')
    const { give, given } = keeper()
    for (const locked of [false, false, true, true, false]) give(locked)
    expect(given.map((tasks) => tasks.length)).toEqual([2, 0, 2])
    setLanguage('en')
    give(false)
    expect(given.at(-1)!.map((task) => task.title)).toEqual(['New Window', 'New Private Window'])
  })

  it('are only for a built Lucium on Windows: from the sources the program is Electron alone', () => {
    for (const ports of [{ platform: 'darwin' as const }, { platform: 'linux' as const }, { packaged: false }]) {
      const { give, given } = keeper(ports)
      give(false)
      expect(given).toEqual([])
    }
  })

  it('leave a line in the log when Windows refuses them', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    keeper({ setUserTasks: () => false }).give(false)
    expect(warned).toHaveBeenCalledWith(expect.stringContaining('[taskbar]'))
    warned.mockRestore()
  })
})
