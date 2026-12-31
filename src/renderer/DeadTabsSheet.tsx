import { useEffect, useState } from 'react'
import { deadTabGroups, deadTabRows, withLaterEntries, type DeadTabEntry, type DeadTabRow } from '@shared/dead-tabs'
import { t, tp } from '@shared/i18n'
import { api, useSnapshot } from './api'
import { TabMark } from './TabPicture'
import { Button, IconButton } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './dead-tabs.css'

/**
 * The dead tabs: the tabs whose site no longer answers, after « Actualiser tous les onglets » or the load of every tab at launch (shared/dead-tabs.ts decides
 * which). The title says how many did not load. One list, the pinned tabs first. Each row has a tick box (ticked at first), the icon, the name, the address,
 * the space when there are several, the reason as a tag, and « Réessayer »; a click on the row shows the tab behind the sheet. « Archiver {n} onglets » (the
 * number follows the boxes) sends them to the archive in one go, a pinned one with them (the archive brings it back pinned), so that one « Annuler » brings
 * them all back, and keeps the unticked ones: a tab kept is not offered again for its address for a while (`DEAD_KEPT_MS`). « Plus tard » and Escape leave
 * without choosing: nothing is remembered, and the next run offers them again. While a run goes on, the tabs it finds are added as they come (`deadTabs` of
 * the snapshot), the ones already there keeping their tick.
 */
export function DeadTabsSheet({ entries, initialOff }: {
  entries: readonly DeadTabEntry[]
  /** The rows unticked when it opens (the tests open it so). */
  initialOff?: ReadonlySet<string>
}) {
  const snapshot = useSnapshot()
  const act = api()
  const [off, setOff] = useState<ReadonlySet<string>>(initialOff ?? new Set())
  const [shown, setShown] = useState<string | null>(null)
  // The tabs « Essayer » found answering leave the list; the sheet goes with the last one.
  const answered = new Set(snapshot?.deadAnswered)
  const offered = snapshot ? withLaterEntries(entries, snapshot.deadTabs).filter((entry) => !answered.has(entry.id)) : []
  const allAnswer = snapshot !== null && entries.length > 0 && offered.length === 0
  useEffect(() => {
    if (allAnswer) api().closeOverlay()
  }, [allAnswer])
  if (!snapshot) return null

  const groups = deadTabGroups(deadTabRows(offered, snapshot.state, Date.now()))
  // The pinned tabs first, in one list.
  const rows = groups.flatMap((group) => group.rows)
  const pinned = rows.filter((row) => row.tab.pinned).length
  const ticked = rows.filter((row) => !off.has(row.tab.id))
  const allTicked = ticked.length === rows.length
  const archive = () => {
    if (ticked.length > 0) void act.dispatch({ type: 'tabs/archive-many', ids: ticked.map((row) => row.tab.id), ...(ticked.some((row) => row.tab.pinned) ? { pinned: true as const } : {}) })
    const kept = rows.filter((row) => off.has(row.tab.id)).map((row) => row.tab.id)
    if (kept.length > 0) void act.dispatch({ type: 'tabs/keep-dead', ids: kept })
    act.closeOverlay()
  }
  // « Réessayer » loads the page again where it is (main/shell/browser-reload.ts); not while a run is already under way.
  const trying = snapshot.reloadRun !== undefined
  const retry = (ids: string[]) => void act.dispatch({ type: 'tabs/try-dead', ids })
  const toggle = (id: string) => {
    const next = new Set(off)
    if (!next.delete(id)) next.add(id)
    setOff(next)
  }
  const show = (id: string) => {
    void act.dispatch({ type: 'tab/select', id })
    setShown(id)
  }
  const rowOf = (row: DeadTabRow) => {
    const id = row.tab.id
    return (
      <li key={id} className={`lu lu-row dt-row${off.has(id) ? ' off' : ''}`} aria-current={shown === id ? 'true' : undefined}>
        <input className="dt-box" type="checkbox" checked={!off.has(id)} aria-label={row.tab.pinned ? t('dead-tabs.retirer-name', { name: row.name }) : t('dead-tabs.fermer-name', { name: row.name })} onChange={() => toggle(id)} />
        <button type="button" className="dt-show" aria-label={t('dead-tabs.afficher-l-onglet-name', { name: row.name })} onClick={() => show(id)}>
          <span className="lu-row-icon dt-icon" aria-hidden="true">
            <TabMark tab={row.tab} />
          </span>
          <span className="lu-row-text dt-text">
            <span className="lu-row-title dt-name" title={row.name}>
              {row.name}
            </span>
            <span className="lu-row-sub dt-address" title={row.tab.url}>
              {shown === id && <span className="dt-shown">{t('dead-tabs.affiche-derriere')} · </span>}
              {row.space && <span className="dt-space">{row.space} · </span>}
              {row.address}
            </span>
          </span>
        </button>
        <span className="lu-tag dt-why">{row.reason}</span>
        <IconButton icon="reload" dataAction="try" disabled={trying} label={t('dead-tabs.essayer-name', { name: row.name })} onClick={() => retry([id])} />
      </li>
    )
  }

  return (
    <Sheet
      width={640}
      icon="warning"
      title={tp('dead-tabs.titre', rows.length)}
      footStart={
        <Button variant="text" dataAction="try-all" disabled={trying} onClick={() => retry(rows.map((row) => row.tab.id))}>
          {t('dead-tabs.tout-essayer')}
        </Button>
      }
      actions={
        <>
          {/* As Escape: leaves without choosing, the next run offers them again. */}
          <Button variant="secondary" dataAction="close" onClick={() => act.closeOverlay()}>
            {t('dead-tabs.plus-tard')}
          </Button>
          <Button variant="primary" type="submit" autoFocus disabled={ticked.length === 0}>
            {tp('dead-tabs.archiver-onglets', ticked.length)}
          </Button>
        </>
      }
      onCancel={() => act.closeOverlay()}
      onSubmit={() => ticked.length > 0 && archive()}
    >
      <p className="dt-help">{t(rows.length === 1 ? 'dead-tabs.aide-un' : 'dead-tabs.aide')}</p>
      {snapshot.reloadRun && <p className="dt-help dt-running">{t('dead-tabs.en-cours')}</p>}
      <div className="dt-all">
        <label className="dt-all-label">
          <input className="dt-box" type="checkbox" data-action="all" checked={allTicked} onChange={() => setOff(allTicked ? new Set(rows.map((row) => row.tab.id)) : new Set())} />
          {t('dead-tabs.tout-selectionner')}
        </label>
        {/* Said only when pinned tabs are among the rows: they leave the pinned tabs too. */}
        {pinned > 0 && (
          <span className="dt-counts">
            {tp('dead-tabs.epingles', pinned)}
            {rows.length > pinned && ` · ${tp('dead-tabs.du-jour', rows.length - pinned)}`}
          </span>
        )}
      </div>
      <ul className="dt-rows lu-lined">{rows.map(rowOf)}</ul>
      {/* What the button says, said to a screen reader when the boxes change. */}
      <p className="lu-sr" aria-live="polite">
        {tp('dead-tabs.onglets-coches', ticked.length)}
      </p>
    </Sheet>
  )
}
