// The tasks of the Windows taskbar (right click on the icon of Lucium), the counterpart of the menu of the Dock: a new window, a new private window. Each task
// starts the program again with a switch (shared/launch-flags.ts), which the instance that runs answers (single-instance.ts). Linux has the same two in its
// launcher, written in the .desktop file (electron-builder.yml).

import type { Task } from 'electron'
import { LAUNCHER_WINDOW_SWITCH } from '@shared/launch-flags'
import { t } from '@shared/i18n'

/** The tasks for `program` (the path of Lucium.exe), in the language of the interface. None while Lucium is locked: the Dock offers no window then either. */
export function taskbarTasks(program: string, locked: boolean): Task[] {
  if (locked) return []
  const task = (title: string, kind: 'new' | 'private'): Task => ({ program, arguments: `${LAUNCHER_WINDOW_SWITCH}=${kind}`, title, description: title, iconPath: program, iconIndex: 0 })
  return [task(t('menu.nouvelle-fenetre'), 'new'), task(t('menu.nouvelle-fenetre-privee'), 'private')]
}

export interface TaskbarPorts {
  platform: NodeJS.Platform
  /** Whether this is a built Lucium: from the sources the program is Electron, which a task would start without the application. */
  packaged: boolean
  program: string
  setUserTasks(tasks: Task[]): boolean
}

/** Gives the taskbar its tasks, again only when they changed (the language, the lock). */
export function taskbarTasksKeeper(ports: TaskbarPorts): (locked: boolean) => void {
  let given: string | null = null
  return (locked) => {
    if (ports.platform !== 'win32' || !ports.packaged) return
    const tasks = taskbarTasks(ports.program, locked)
    const key = JSON.stringify(tasks)
    if (key === given) return
    given = key
    if (!ports.setUserTasks(tasks)) console.warn('[taskbar] Windows refused the tasks of the icon')
  }
}
