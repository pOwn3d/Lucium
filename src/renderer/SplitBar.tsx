// The layout bar under the panes of a split view of two: 30 / 70, 50 / 50, 70 / 30, "Échanger" and, while the setting that
// offers it is on, "Défilement synchronisé". It sits in the strip the shell keeps free under the panes (shared/split.ts, `splitPaneStage`): a native page
// is never drawn under it. What it shows and what each button does is decided in shared/split-bar.ts.

import type { CSSProperties } from 'react'
import type { SplitView } from '@shared/model'
import { t } from '@shared/i18n'
import { presetLabel, splitBarAction, splitBarItems, type SplitBarItem } from '@shared/split-bar'
import { api } from './api'
import './split-bar.css'
import { SizedIcon } from './ui/SizedIcon'


/** The icons of the two buttons that have one (16 px, 1.5 px stroke). */
export function SwapGlyph() {
  return (
    <SizedIcon name="swap" size={14} />
  )
}

export function SyncGlyph({ size = 14 }: { size?: number }) {
  return (
    <SizedIcon name="sync-scroll" size={size} />
  )
}

export function SplitBar({ split, scrollSync, synced, style }: { split: SplitView; scrollSync: boolean; synced: boolean; style: CSSProperties }) {
  const items = splitBarItems(split, { scrollSync, synced })
  if (items.length === 0) return null

  const run = (item: SplitBarItem) => {
    if (item.kind === 'sync') return api().setScrollSynced(split.id, !synced)
    const action = splitBarAction(split, item)
    if (action) void api().dispatch(action)
  }

  return (
    <div className="split-bar-row" style={style}>
      <div className="split-bar" role="group" aria-label={t('split-bar.disposition-des-volets')}>
        {items.map((item) => {
          if (item.kind === 'ratio') {
            return (
              <button key={`ratio-${item.first}`} type="button" className="sb-btn num" aria-pressed={item.pressed} onClick={() => run(item)}>
                {presetLabel(item.first)}
              </button>
            )
          }
          if (item.kind === 'swap') {
            return (
              <span key="swap" className="sb-group">
                <span className="sb-sep" aria-hidden="true" />
                <button type="button" className="sb-btn" onClick={() => run(item)}>
                  <SwapGlyph />
                  {t('split-bar.echanger')}
                </button>
              </span>
            )
          }
          return (
            <button key="sync" type="button" className="sb-btn" aria-pressed={item.pressed} title={t('split-bar.les-deux-volets-defilent-ensemble')} onClick={() => run(item)}>
              <SyncGlyph />
              {t('split-bar.defilement-synchronise')}
            </button>
          )
        })}
      </div>
    </div>
  )
}
