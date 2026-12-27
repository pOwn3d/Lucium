import { useState } from 'react'
import { AUTO_RELOAD_DEFAULT_SECONDS, INTERVAL_UNITS, isAutoReloadable, parseAutoReloadInterval, splitInterval, type IntervalUnit } from '@shared/auto-reload'
import type { TabItem } from '@shared/model'
import type { PlusAnchor } from '@shared/plus-menu'
import { t } from '@shared/i18n'
import { api, useSnapshot } from './api'
import { ReloadGlyph, Sheet, SheetField, useSpaceHue } from './templates'
import { Select } from './ui/Select'
import { Checkbox } from './ui/controls'
import './auto-reload.css'

/** The durations offered as pills, in seconds. */
const DURATIONS: readonly number[] = [10, 30, 60, 300, 900]

/** « 30 s », « 5 min »: the short form of a duration of the pills or of the field. */
export const shortDuration = (seconds: number): string =>
  seconds % 3600 === 0 ? t('auto-reload-panel.court-h', { count: seconds / 3600 }) : seconds % 60 === 0 ? t('auto-reload-panel.court-min', { count: seconds / 60 }) : t('auto-reload-panel.court-s', { count: seconds })

/** Waits for the first snapshot: the field starts from the tab's own interval. */
export function AutoReloadPanel({ tabId, anchor }: { tabId: string; anchor?: PlusAnchor }) {
  const snapshot = useSnapshot()
  const tab = snapshot?.state.tabs.find((t) => t.id === tabId)
  if (!tab) return null
  return <AutoReloadSheet tab={tab} anchor={anchor} />
}

/**
 * "Recharger automatiquement ▸ Personnalisé…": the interval of one tab typed in, in seconds, minutes or hours. The button is the
 * confirmation; the panel says what is wrong (too short, too long, not a number) rather than correcting the number silently.
 * A sheet of the small editors, hung from the row of the tab when the request knows it (`anchor`).
 */
function AutoReloadSheet({ tab, anchor }: { tab: TabItem; anchor?: PlusAnchor }) {
  const act = api()
  const hue = useSpaceHue()
  const start = splitInterval(tab.autoReload?.seconds ?? AUTO_RELOAD_DEFAULT_SECONDS)
  const [text, setText] = useState(start.value)
  const [unit, setUnit] = useState<IntervalUnit>(start.unit)
  // A new reload is for the tab on screen: fewer requests, and no page that reloads out of sight.
  const [visibleOnly, setVisibleOnly] = useState(tab.autoReload ? tab.autoReload.visibleOnly === true : true)
  // « Autre… » opens the free field; it is open from the start for an interval none of the pills says.
  const [other, setOther] = useState(() => !DURATIONS.includes(tab.autoReload?.seconds ?? AUTO_RELOAD_DEFAULT_SECONDS))
  const reloadable = isAutoReloadable(tab.url)
  const parsed = parseAutoReloadInterval(text, unit)
  const error = 'error' in parsed ? parsed.error : null

  const apply = () => {
    if ('seconds' in parsed && reloadable) void act.dispatch({ type: 'tab/auto-reload', id: tab.id, seconds: parsed.seconds, visibleOnly })
    act.closeOverlay()
  }
  const stop = () => {
    void act.dispatch({ type: 'tab/auto-reload', id: tab.id, seconds: null })
    act.closeOverlay()
  }

  return (
    <Sheet
      className="auto-reload"
      title={t('menu.recharger-automatiquement')}
      context={tab.title}
      glyph={<ReloadGlyph />}
      hue={hue}
      anchor={anchor}
      side="right"
      onCancel={() => act.closeOverlay()}
      primary={{ label: 'seconds' in parsed ? t('auto-reload-panel.actualiser-toutes-les', { duration: shortDuration(parsed.seconds) }) : t('auto-reload-panel.activer'), disabled: error !== null || !reloadable }}
      onSubmit={apply}
      footStart={
        tab.autoReload ? (
          <button type="button" className="tk-btn quiet danger" onClick={stop}>
            {t('auto-reload-panel.desactiver')}
          </button>
        ) : undefined
      }
    >
      <p className="sh-help">{t('auto-reload-panel.aide')}</p>
      <div className="auto-reload-pills" role="group" aria-label={t('auto-reload-panel.toutes-les')}>
        {DURATIONS.map((seconds) => (
          <button
            key={seconds}
            type="button"
            className="auto-reload-pill"
            aria-pressed={!other && 'seconds' in parsed && parsed.seconds === seconds}
            data-autofocus={!other && 'seconds' in parsed && parsed.seconds === seconds ? '' : undefined}
            onClick={() => {
              const split = splitInterval(seconds)
              setText(split.value)
              setUnit(split.unit)
              setOther(false)
            }}
          >
            {shortDuration(seconds)}
          </button>
        ))}
        <button type="button" className="auto-reload-pill" aria-pressed={other} onClick={() => setOther(true)}>
          {t('auto-reload-panel.autre')}
        </button>
      </div>
      {!reloadable && (
        <p className="sh-error" role="alert">
          {t('auto-reload-panel.page-non-rechargeable')}
        </p>
      )}
      {other && (
        <SheetField label={t('auto-reload-panel.toutes-les')} error={error ?? undefined}>
          {(field) => (
            <span className="auto-reload-fields">
              <input className="tk-field" {...field} data-autofocus spellCheck={false} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
              <Select<IntervalUnit>
                className="auto-reload-unit"
                label={t('auto-reload-panel.unite')}
                value={unit}
                onChange={setUnit}
                options={INTERVAL_UNITS.map((u) => ({ value: u.unit, label: u.label }))}
              />
            </span>
          )}
        </SheetField>
      )}
      <Checkbox label={t('auto-reload.seulement-si-visible')} checked={visibleOnly} onChange={setVisibleOnly} />
    </Sheet>
  )
}
