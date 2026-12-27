// The pages the task manager may end. A private or guest window is a browser of its own, outside the window group: without this, its pages
// matched no tab, and « Terminer la tâche » stayed grey on them.

import { t } from '@shared/i18n'
import { peekWindowManager } from './window-manager-holder'

export interface PageOwner {
  pageProcesses(): Map<number, string>
  holdsUnsentInput(pid: number): Promise<boolean>
}

const privateBrowsers = (): PageOwner[] => peekWindowManager()?.privateWindows().map((record) => record.browser) ?? []

/** Process id → name, for the group and for the private and guest windows, whose titles never leave them. */
export function taskPages(group: PageOwner): Map<number, string> {
  const pages = new Map(group.pageProcesses())
  for (const browser of privateBrowsers()) for (const pid of browser.pageProcesses().keys()) pages.set(pid, t('processes.page-privee'))
  return pages
}

/** Whether a page of this process, in any window, holds input not sent. */
export async function taskHoldsUnsentInput(group: PageOwner, pid: number): Promise<boolean> {
  const answers = await Promise.all([group, ...privateBrowsers()].map((browser) => browser.holdsUnsentInput(pid)))
  return answers.some(Boolean)
}
