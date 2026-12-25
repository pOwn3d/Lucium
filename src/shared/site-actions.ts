// The page actions of the menu « Plus d'actions » (SPEC § 19.9): the ones the toolbar used to carry as buttons (Retoucher, Partager, Annoter, notes, split view)
// and the tools of the page. The tiles at the top of the site panel (the shield) draw the same list without its rules (card 1793: both places, one list).
// Pure: the menu and the panel draw what is listed here, and a test pins which action is offered when.

import type { Settings } from './model'
import { showsNotesListButton } from './notes'

export type SiteActionId = 'find' | 'translate' | 'translate-text' | 'translate-zone' | 'capture' | 'annotate' | 'json' | 'tweak' | 'share' | 'notes' | 'split' | 'qr'
/** A filet between two groups of the menu. */
export type SiteActionEntry = SiteActionId | 'separator'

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
  /** The system reads the text of a picture (see `PLATFORM_FACTS`). */
  imageText: boolean
}

/** A page that is a JSON document by its address (« …/data.json »): the formatter is offered there only (SPEC § 19.9). */
export const isJsonAddress = (url: string): boolean => URL.canParse(url) && /\.json$/i.test(new URL(url).pathname)

/**
 * The entries of the menu « Plus d'actions », in the order of SPEC § 19.9: search, translate, capture, annotate, JSON, a rule, Tweak, share, a rule, notes, split view
 * (and the QR code of the page at the end). An action that cannot work for this page is left out, not greyed: an entry that does nothing is noise, and a rule
 * is drawn only between two groups that both have something.
 */
export function siteActions(f: SiteActionFacts): SiteActionEntry[] {
  const web = /^https?:/i.test(f.url)
  const first: SiteActionId[] = ['find']
  if (f.settings.translateLocal) {
    first.push('translate', 'translate-text')
    if (f.imageText) first.push('translate-zone')
  }
  first.push('capture')
  if (f.annotateEnabled) first.push('annotate')
  if (f.settings.jsonFormatter && isJsonAddress(f.url)) first.push('json')
  const second: SiteActionId[] = []
  if (f.host !== '' && !f.privateTab && !f.privateWindow) second.push('tweak')
  if (f.shareSheet && web) second.push('share')
  const third: SiteActionId[] = []
  if (showsNotesListButton(f.settings, f.privateWindow)) third.push('notes')
  third.push('split')
  if (f.settings.qrCode && web) third.push('qr')
  return [first, second, third].filter((group) => group.length > 0).flatMap((group, index): SiteActionEntry[] => (index === 0 ? group : ['separator', ...group]))
}
