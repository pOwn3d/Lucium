// The page actions that the site panel (the shield) offers as tiles: the ones the toolbar used to carry as buttons (Retoucher, Partager, Annoter, notes,
// split view) and the tools of the page. Pure: the panel draws what is listed here, and a test pins which action is offered when.

import type { Settings } from './model'
import { showsNotesListButton } from './notes'

export type SiteActionId = 'find' | 'capture' | 'translate' | 'json' | 'tweak' | 'share' | 'annotate' | 'notes' | 'split' | 'qr'

export interface SiteActionFacts {
  url: string
  host: string
  /** The tab, or the window it is in, is private: a Tweak is kept in the profile, the notes are refused. */
  privateTab: boolean
  privateWindow: boolean
  settings: Pick<Settings, 'translateLocal' | 'jsonFormatter' | 'qrCode' | 'notes' | 'notesListButton'>
  /** The system has a share menu (see `PLATFORM_FACTS`). */
  shareSheet: boolean
  /** The page annotation is on (the snapshot says so). */
  annotateEnabled: boolean
}

/** The actions to draw, in order. An action that cannot work for this page is left out, not greyed: a tile that does nothing is noise. */
export function siteActions(f: SiteActionFacts): SiteActionId[] {
  const web = /^https?:/i.test(f.url)
  const ids: SiteActionId[] = ['find', 'capture']
  if (f.settings.translateLocal) ids.push('translate')
  if (f.settings.jsonFormatter) ids.push('json')
  if (f.host !== '' && !f.privateTab && !f.privateWindow) ids.push('tweak')
  if (f.shareSheet && web) ids.push('share')
  if (f.annotateEnabled) ids.push('annotate')
  if (showsNotesListButton(f.settings, f.privateWindow)) ids.push('notes')
  ids.push('split')
  if (f.settings.qrCode && web) ids.push('qr')
  return ids
}
