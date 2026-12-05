// The reminder of the notes of a site (setting `notesSiteReminder`): when the page on screen has loaded, a notice of the window says its site has notes,
// with a button that opens the panel. Once per site and per window: closing the notice, or letting it go, is enough until the next launch.

import type { Settings } from '@shared/model'
import { siteReminder, type Note } from '@shared/notes'
import { t, tp } from '@shared/i18n'

export interface SiteReminderHost {
  settings: Pick<Settings, 'notes' | 'notesSiteReminder'>
  privateWindow: boolean
  /** The notes on the disk now, asked for only when a reminder can come. */
  read: () => readonly Note[]
  /** Whether a notice is on screen: the reminder never takes the place of one, it waits for the next page of the site. */
  busy: boolean
  /** The sites this window has reminded of. */
  reminded: Set<string>
  show: (message: string, action: { label: string; run: () => void }) => void
  openNotes: () => void
}

export function remindSiteNotes(tab: { url: string; private?: boolean }, host: SiteReminderHost): void {
  if (host.busy) return
  const reminder = siteReminder({ settings: host.settings, privateWindow: host.privateWindow, tab, reminded: host.reminded, read: host.read })
  if (!reminder) return
  host.reminded.add(reminder.host)
  host.show(tp('notes.rappel-site', reminder.count, { host: reminder.host }), { label: t('notes.voir-les-notes'), run: host.openNotes })
}
