// The eight buttons of board TB02 (capture, downloads, split view, reader, floating window, translate, annotate, share). Each runs the command its menu
// entry runs, and reads the snapshot itself: the memoized bar is not drawn again for a download or a translation.

import { Fragment, type CSSProperties } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import type { TabItem } from '@shared/model'
import type { ToolbarKeys, ToolbarSuffixes } from '@shared/keybindings'
import type { ToolbarSlot } from '@shared/toolbar-layout'
import { getLanguage, t, tp } from '@shared/i18n'
import { mayGoToMiniWindow } from '@shared/call-window'
import { PLATFORM_FACTS, platformOf } from '@shared/platform'
import { isPdfViewerUrl } from '@shared/pdf-viewer'
import { canRead } from '@shared/reader'
import { splitIsFull } from '@shared/sidebar'
import { targetLanguage } from '@shared/translate-local'
import { languageName, translateOffer } from '@shared/translate-quick'
import { rectOf } from './anchor'
import { api, useSnapshot } from './api'
import { tipProps } from './tooltip'
import { Icon } from './ui/Icon'

const ACTION_SLOTS = ['capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] as const
type ActionSlot = (typeof ACTION_SLOTS)[number]
export const isActionSlot = (slot: ToolbarSlot): slot is ActionSlot => (ACTION_SLOTS as readonly ToolbarSlot[]).includes(slot)

/** Whether this system and this build have the button at all: it is neither drawn nor offered by the sheet otherwise. */
export function offeredSlot(slot: ToolbarSlot, snapshot: UiSnapshot | null | undefined): boolean {
  if (slot === 'share') return PLATFORM_FACTS[platformOf(snapshot?.platform ?? '')].shareSheet
  if (slot === 'annotate') return snapshot?.annotateEnabled === true
  return true
}

interface Look {
  /** The name read aloud, and the tooltip when `tip` is left out. */
  name: string
  tip?: string
  icon: string
  /** Why the button cannot be used now; it then stays in the order of Tab, with these words. */
  unavailable?: string | null
  lit?: boolean
  /** Set on a button that switches something on and off. */
  pressed?: boolean
  popup?: 'menu' | 'dialog'
  run: (button: HTMLElement) => void
}

/** The buttons whose command has a shortcut: their tooltip says it, as the other buttons of the bar do. */
const COMMANDS: Partial<Record<ActionSlot, keyof ToolbarKeys>> = { split: 'addSplit', annotate: 'annotate', share: 'share' }

/** The downloads still under way, paused ones included. */
const runningDownloads = (snapshot: UiSnapshot | null | undefined) => (snapshot?.downloads ?? []).filter((download) => download.state === 'progressing')

/** The indicator of a button that is not pinned: drawn while a download runs, never before nor after. */
export function TransientDownloads({ current, keys, suffixes }: { current: TabItem | undefined; keys: ToolbarKeys; suffixes: ToolbarSuffixes }) {
  return runningDownloads(useSnapshot()).length === 0 ? null : <ToolbarAction id="downloads" current={current} held={{}} keys={keys} suffixes={suffixes} />
}

/** The progress of every running download together, under the icon; no figure when one of them does not say its size. */
function DownloadProgress({ snapshot }: { snapshot: UiSnapshot | null | undefined }) {
  const running = runningDownloads(snapshot)
  if (running.length === 0) return null
  const unknown = running.some((download) => !(download.totalBytes > 0))
  const received = running.reduce((sum, download) => sum + download.receivedBytes, 0)
  const total = running.reduce((sum, download) => sum + download.totalBytes, 0)
  const done = unknown ? '100%' : `${Math.min(100, Math.round((received / total) * 100))}%`
  return <span className="tb-dl-progress" data-unknown={unknown || undefined} style={{ '--done': done } as CSSProperties} aria-hidden="true" />
}

export function ToolbarAction({ id, current, held, keys, suffixes }: { id: ActionSlot; current: TabItem | undefined; held: object; keys: ToolbarKeys; suffixes: ToolbarSuffixes }) {
  const snapshot = useSnapshot()
  if (!offeredSlot(id, snapshot)) return null
  const look = lookOf(id, current, snapshot)
  const off = Boolean(look.unavailable)
  const words = `tb-${id}-words`
  const command = COMMANDS[id]
  const pressedKeys = command && keys[command].length > 0 ? [...keys[command]] : undefined
  return (
    <Fragment>
      <button
        {...held}
        className={`tb-button tb-action tb-do-${id}${look.lit === true ? ' tb-lit' : ''}`}
        aria-label={look.name}
        aria-pressed={look.pressed}
        aria-haspopup={look.popup}
        aria-disabled={off ? true : undefined}
        aria-describedby={off ? words : undefined}
        {...tipProps(`${look.tip ?? look.name}${command ? suffixes[command] : ''}`, pressedKeys, undefined, undefined, look.unavailable ?? undefined)}
        onClick={off ? undefined : (e) => look.run(e.currentTarget)}
      >
        <Icon name={look.icon} />
        {id === 'downloads' && <DownloadProgress snapshot={snapshot} />}
      </button>
      {off && (
        <span id={words} className="lu-sr">
          {look.unavailable}
        </span>
      )}
    </Fragment>
  )
}

function lookOf(id: ActionSlot, current: TabItem | undefined, snapshot: UiSnapshot | null | undefined): Look {
  const url = current?.url ?? ''
  const entry = current ? snapshot?.runtime?.tabs[current.id] : undefined
  const web = /^https?:\/\//i.test(url)
  // A page of Lucium itself has nothing to capture or to annotate; a file of this computer does.
  const notAPage = web || url.startsWith('file:') ? null : t('toolbar.indisponible-sur-cette-page')
  const notWeb = web ? null : t('toolbar.indisponible-sur-cette-page')
  // Board TB02: capture and annotate are greyed on a PDF too.
  const pageOrPdf = notAPage ?? (snapshot?.onPdf === true || isPdfViewerUrl(url) ? t('toolbar.indisponible-sur-un-pdf') : null)
  switch (id) {
    case 'capture':
      return { name: t('toolbar.capture-voix'), tip: t('toolbar.capturer-la-page'), icon: 'capture', popup: 'menu', unavailable: pageOrPdf, run: (button) => api().showMenu({ kind: 'toolbar', id: 'capture', anchor: rectOf(button) }) }
    case 'downloads': {
      const count = (snapshot?.downloads ?? []).filter((download) => download.state === 'progressing' && download.paused !== true).length
      const name = count === 0 ? t('toolbar.telechargements') : tp('toolbar.telechargements-en-cours', count)
      return { name, icon: count === 0 ? 'download' : 'download-progress', lit: count > 0, popup: 'dialog', run: () => api().openOverlay({ panel: 'downloads' }) }
    }
    case 'split': {
      const full = snapshot ? splitIsFull(snapshot.state) : false
      // Board TB02: a space with a single page has nothing to put beside it.
      const alone = current !== undefined && (snapshot?.state.tabs ?? []).filter((tab) => tab.spaceId === current.spaceId).length < 2
      const why = current === undefined ? t('toolbar.indisponible-sur-cette-page') : full ? t('split-drop.quatre-volets-au-plus') : alone ? t('toolbar.une-seule-page') : null
      return { name: t('toolbar.vue-scindee'), icon: 'split', popup: 'dialog', unavailable: why, run: () => api().openOverlay({ panel: 'commandbar', mode: 'split', initial: '' }) }
    }
    case 'reader': {
      const open = entry?.reader === true
      return { name: t('toolbar.mode-lecture'), icon: 'reader', pressed: open, lit: open, unavailable: open ? null : !canRead(url) ? t('toolbar.indisponible-sur-cette-page') : entry?.noArticle === true ? t('toolbar.pas-d-article') : null, run: () => api().nav('reader') }
    }
    case 'floating': {
      const out = entry?.callOut !== undefined
      const may = current !== undefined && mayGoToMiniWindow({ url, privateWindow: snapshot?.private === true, privateTab: current.private === true, locked: false })
      return { name: t('toolbar.ouvrir-en-fenetre-flottante'), icon: 'mini-window', unavailable: out || may ? null : t('toolbar.indisponible-sur-cette-page'), run: () => api().nav('float') }
    }
    case 'translate': {
      const settings = snapshot?.state.settings
      const offer = settings ? translateOffer(settings.translateLocal, url, entry, targetLanguage(settings, getLanguage())) : null
      const done = offer?.state === 'translated'
      const name = done ? t('toolbar.traduite-en', { language: languageName(offer.to) }) : t('toolbar.traduire-la-page')
      const why = offer ? null : settings?.translateLocal === true && web ? t('toolbar.deja-dans-votre-langue') : t('toolbar.indisponible-sur-cette-page')
      return { name, icon: 'translate', lit: done, popup: 'dialog', unavailable: why, run: (button) => api().openOverlay({ panel: 'translatepop', anchor: rectOf(button) }) }
    }
    case 'annotate': {
      const on = snapshot?.annotating === true
      // A running annotation can always be ended, whatever the page became.
      return { name: t('toolbar.annoter-la-page-titre'), icon: 'annotate', pressed: on, lit: on, unavailable: on ? null : pageOrPdf, run: () => api().annotatePage() }
    }
    case 'share':
      return { name: t('toolbar.partager-la-page'), icon: 'share', unavailable: notWeb, run: () => api().shareSite() }
  }
}
