import { useEffect, useState } from 'react'
import { deadTabGroups, deadTabRows, withLaterEntries, type DeadTabEntry, type DeadTabGroupKind, type DeadTabRow } from '@shared/dead-tabs'
import { t, tp } from '@shared/i18n'
import { api, useSnapshot } from './api'
import { TabMark } from './TabPicture'
import { Button } from './ui/controls'
import { RowMore } from './ui/RowMore'
import { Sheet } from './ui/surfaces'
import './dead-tabs.css'

const GROUP_TITLES: Record<DeadTabGroupKind, () => string> = {
  pinned: () => t('dead-tabs.groupe-epingles'),
  today: () => t('dead-tabs.groupe-aujourd-hui')
}

/**
 * « Sites qui ne répondent plus »: the tabs whose site no longer answers, after « Actualiser tous les onglets » or the load of every tab at launch
 * (shared/dead-tabs.ts decides which). The pinned tabs come first, in a group of their own, then those of the day. Each row has the icon, the name,
 * the address and the reason (a tag), the space when there are several, and a tick box, ticked at first: the tick box is the only control of a row, and
 * its actions (« Afficher », « Fermer ») show on the chosen row alone, the one the pointer or the keyboard is on (design handoff § 13 and § 4.4).
 * « Afficher » shows the tab behind the sheet, to see what it was before deciding. « Archiver {n} onglets » (the number follows the boxes) sends them to
 * the archive in one go, a pinned one with them (out of the pinned tabs; the archive brings it back pinned), so that one « Annuler » brings them all
 * back, and keeps the others; « Tout garder » keeps them all. A tab kept is not offered again for its address for a while (`DEAD_KEPT_MS`). Escape leaves
 * without choosing: nothing is remembered, and the next run offers them again. While a run goes on, the tabs it finds are added at the end of their group
 * (`deadTabs` of the snapshot), the ones already there keeping their place and their tick.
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
  // The rows in the order they are shown: the pinned ones first.
  const rows = groups.flatMap((group) => group.rows)
  // A heading only when it says something: the pinned tabs are named as such, and the tabs of the day only beside them.
  const headed = groups.some((group) => group.kind === 'pinned')
  const ticked = rows.filter((row) => !off.has(row.tab.id))
  const keep = (ids: string[]) => {
    if (ids.length > 0) void act.dispatch({ type: 'tabs/keep-dead', ids })
  }
  const close = () => {
    if (ticked.length > 0) void act.dispatch({ type: 'tabs/archive-many', ids: ticked.map((row) => row.tab.id), ...(ticked.some((row) => row.tab.pinned) ? { pinned: true as const } : {}) })
    keep(rows.filter((row) => off.has(row.tab.id)).map((row) => row.tab.id))
    act.closeOverlay()
  }
  const keepAll = () => {
    keep(rows.map((row) => row.tab.id))
    act.closeOverlay()
  }
  // One row at once, without ticking: the tab goes to the archive as the ticked ones do (« Annuler » brings it back), a pinned one out of the pinned tabs.
  // The sheet stays for the others, and goes with the last one.
  const closeOne = (row: DeadTabRow) => {
    void act.dispatch({ type: 'tabs/archive-many', ids: [row.tab.id], ...(row.tab.pinned ? { pinned: true as const } : {}) })
    if (rows.length === 1) act.closeOverlay()
  }
  // « Essayer » loads the page again where it is (main/shell/browser-reload.ts); not while a run is already under way.
  const trying = snapshot.reloadRun !== undefined
  const retry = (ids: string[]) => void act.dispatch({ type: 'tabs/try-dead', ids })
  const toggle = (id: string) => {
    const next = new Set(off)
    if (!next.delete(id)) next.add(id)
    setOff(next)
  }
  const rowOf = (row: DeadTabRow) => {
    const id = row.tab.id
    return (
      <li key={id} className={`lu lu-row dt-row${off.has(id) ? ' off' : ''}`} aria-current={shown === id ? 'true' : undefined}>
        <input className="dt-box" type="checkbox" checked={!off.has(id)} aria-label={row.tab.pinned ? t('dead-tabs.retirer-name', { name: row.name }) : t('dead-tabs.fermer-name', { name: row.name })} onChange={() => toggle(id)} />
        <span className="lu-row-icon dt-icon" aria-hidden="true">
          <TabMark tab={row.tab} />
        </span>
        <span className="lu-row-text dt-text">
          <span className="lu-row-title dt-name" title={row.name}>
            {row.name}
          </span>
          <span className="lu-row-sub dt-address" title={row.tab.url}>
            {/* What a long address would push out of sight comes before it. */}
            <span className="dt-why">{row.reason}</span>
            {shown === id && <span className="dt-shown"> · {t('dead-tabs.affiche-derriere')}</span>}
            {row.space && <span className="dt-space"> · {row.space}</span>} · {row.address}
          </span>
        </span>
        <span className="dt-actions">
          <Button variant="secondary" dataAction="try" disabled={trying} ariaLabel={t('dead-tabs.essayer-name', { name: row.name })} onClick={() => retry([id])}>
            {t('dead-tabs.essayer')}
          </Button>
          <button
            type="button"
            className="lu lu-btn secondary dt-show"
            aria-label={t('dead-tabs.afficher-l-onglet-name', { name: row.name })}
            onClick={() => {
              void act.dispatch({ type: 'tab/select', id })
              setShown(id)
            }}
          >
            {t('dead-tabs.afficher')}
          </button>
          <RowMore label={t('dead-tabs.actions-de-name', { name: row.name })}>
            <button type="button" className="lu lu-btn text dt-close" aria-label={row.tab.pinned ? t('dead-tabs.retirer-cet-onglet-name', { name: row.name }) : t('dead-tabs.fermer-cet-onglet-name', { name: row.name })} onClick={() => closeOne(row)}>
              {row.tab.pinned ? t('dead-tabs.retirer') : t('dead-tabs.fermer')}
            </button>
          </RowMore>
        </span>
      </li>
    )
  }

  return (
    <Sheet
      width={640}
      icon="warning"
      title={t('dead-tabs.sites-qui-ne-repondent-plus')}
      count={tp('dead-tabs.onglets', rows.length)}
      footStart={
        <span className="dt-foot-start">
          <Button variant="text" dataAction="try-all" disabled={trying} onClick={() => retry(rows.map((row) => row.tab.id))}>
            {t('dead-tabs.tout-essayer')}
          </Button>
          <Button variant="text" onClick={keepAll}>
            {t('dead-tabs.tout-garder')}
          </Button>
        </span>
      }
      actions={
        <>
          <Button variant="secondary" type="submit" autoFocus disabled={ticked.length === 0}>
            {tp('dead-tabs.archiver-onglets', ticked.length)}
          </Button>
          {/* As Escape: leaves without choosing, the next run offers them again. */}
          <Button variant="secondary" dataAction="close" onClick={() => act.closeOverlay()}>
            {t('templates.fermer')}
          </Button>
        </>
      }
      // Escape leaves without choosing: « Tout garder » remembers a choice, Escape does not.
      onCancel={() => act.closeOverlay()}
      onSubmit={() => ticked.length > 0 && close()}
    >
      <p className="dt-help">{t('dead-tabs.aide')}</p>
      {snapshot.reloadRun && <p className="dt-help dt-running">{t('dead-tabs.en-cours')}</p>}
      {groups.map((group) =>
        headed ? (
          <section key={group.kind} className="dt-group" aria-label={GROUP_TITLES[group.kind]()}>
            <h3 className="dt-group-title">{GROUP_TITLES[group.kind]()}</h3>
            <ul className="dt-rows lu-lined">{group.rows.map(rowOf)}</ul>
          </section>
        ) : (
          <ul key={group.kind} className="dt-rows lu-lined">
            {group.rows.map(rowOf)}
          </ul>
        )
      )}
      {/* What the button says, said to a screen reader when the boxes change. */}
      <p className="lu-sr" aria-live="polite">
        {tp('dead-tabs.onglets-coches', ticked.length)}
      </p>
    </Sheet>
  )
}
