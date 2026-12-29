// A question of Lucium itself (⌘Q, « Tout effacer »): a dialog in the upper third of the page, a tile that says whether it destroys, the facts, and the
// buttons with the cancel at the left of the main one. Return answers the button that has the focus (the main process chooses it: « Annuler » when
// something is lost), Escape cancels. The answer goes to the main process, which acts.

import { useState, type KeyboardEvent } from 'react'
import { askSheetOrder, type AskSheetRequest } from '@shared/ask-sheet'
import { CLEAR_EVERYTHING, CLEAR_PERIODS, type ClearAllScope, type ClearChoice, type ClearPeriod, type ClearSheet, type ClearWhat } from '@shared/clear-all'
import { HISTORY_RANGE_TEXTS } from '@shared/history-range'
import { t, tp } from '@shared/i18n'
import { formatSize } from '@shared/translate-local'
import { api } from './api'
import { Button, Checkbox } from './ui/controls'
import { Select } from './ui/Select'
import { TiledDialog } from './ui/surfaces'
import './ask-sheet.css'

export function AskSheet({ request }: { request: AskSheetRequest }) {
  const act = api()
  const [checked, setChecked] = useState(false)
  const [scope, setScope] = useState<ClearAllScope>(request.clear?.scopes[0]?.scope ?? 'profile')
  const [period, setPeriod] = useState<ClearPeriod>('all')
  const [ticked, setTicked] = useState<ClearWhat>(CLEAR_EVERYTHING)
  // Over a period only the history can be erased: the other boxes are off, whatever was ticked for « Tout ».
  const offersSettings = (request.clear?.scopes.find((entry) => entry.scope === scope)?.settingSites ?? null) !== null
  const what: ClearWhat = period === 'all' ? { ...ticked, siteSettings: ticked.siteSettings && offersSettings } : { history: ticked.history, siteData: false, cache: false, siteSettings: false }
  const nothing = !what.history && !what.siteData && !what.cache && !what.siteSettings

  const answer = (response: number): void => {
    const choice: ClearChoice | undefined = request.clear && response !== request.cancelId ? { scope, period, ...what } : undefined
    act.answerAsk(request.id, response, checked, ...(choice ? [choice] : []))
  }
  const main = request.cancelId === 0 ? 1 : 0

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      answer(request.cancelId)
    } else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
      // From the box to tick: Return still answers the default button.
      event.preventDefault()
      answer(request.defaultId)
    }
  }

  const foot = (
    <>
      {request.check !== undefined && <Checkbox label={request.check} checked={checked} onChange={setChecked} />}
      {askSheetOrder(request).map((index) => (
        <Button
          key={index}
          dataAction={index === request.cancelId ? 'cancel' : index === main ? 'confirm' : 'other'}
          variant={request.safeLast ? (index === request.cancelId ? 'primary' : 'secondary') : index === request.cancelId ? 'secondary' : request.tone === 'destroy' ? (index === main ? 'danger' : 'text-danger') : index === main ? 'primary' : 'secondary'}
          autoFocus={index === request.defaultId}
          disabled={index !== request.cancelId && request.clear !== undefined && nothing}
          onClick={() => answer(index)}
        >
          {request.buttons[index]}
        </Button>
      ))}
    </>
  )

  return (
    <TiledDialog name={request.name} tone={request.tone} icon={request.icon} title={request.title} foot={foot} onKeyDown={onKeyDown}>
      {request.clear ? (
        <ClearFields sheet={request.clear} scope={scope} period={period} ticked={what} onScope={setScope} onPeriod={setPeriod} onTick={(box, on) => setTicked({ ...ticked, [box]: on })} />
      ) : request.bullets ? (
        <ul>
          {request.lines.map((line, index) => (
            // Two pages of one site are two lines with the same words.
            <li key={`${index}-${line}`}>{line}</li>
          ))}
        </ul>
      ) : (
        request.lines.map((line) => <p key={line}>{line}</p>)
      )}
    </TiledDialog>
  )
}

interface ClearFieldsProps {
  sheet: ClearSheet
  scope: ClearAllScope
  period: ClearPeriod
  ticked: ClearWhat
  onScope: (scope: ClearAllScope) => void
  onPeriod: (period: ClearPeriod) => void
  onTick: (box: keyof ClearWhat, on: boolean) => void
}

/** « Effacer les données de navigation »: the period, the profile when there are several, and the boxes with their quantity and effect. */
function ClearFields({ sheet, scope, period, ticked, onScope, onPeriod, onTick }: ClearFieldsProps) {
  const shown = sheet.scopes.find((entry) => entry.scope === scope) ?? sheet.scopes[0]!
  const bounded = period !== 'all'
  const rows: Array<{ box: keyof ClearWhat; name: string; detail: string }> = [
    { box: 'history', name: t('clear-all.historique'), detail: tp('clear-all.pages', shown.pages[period]) },
    { box: 'siteData', name: t('clear-all.cookies-et-donnees'), detail: bounded ? t('clear-all.seulement-tout') : tp('clear-all.deconnexion', shown.cookieSites) },
    { box: 'cache', name: t('clear-all.cache'), detail: bounded ? t('clear-all.seulement-tout') : t('clear-all.cache-effet', { size: formatSize(shown.cacheBytes) }) },
    ...(shown.settingSites === null ? [] : [{ box: 'siteSettings' as const, name: t('clear-all.reglages-des-sites'), detail: bounded ? t('clear-all.seulement-tout') : tp('clear-all.reglages-des-sites-effet', shown.settingSites) }])
  ]
  return (
    <div className="ask-clear">
      <div className="ask-clear-field">
        <span id="ask-clear-period">{t('clear-all.periode')}</span>
        <Select
          labelledBy="ask-clear-period"
          value={period}
          onChange={onPeriod}
          options={CLEAR_PERIODS.map((value) => ({ value, label: value === 'all' ? t('clear-all.periode-tout') : t(HISTORY_RANGE_TEXTS[value].label) }))}
        />
      </div>
      {sheet.scopes.length > 1 && (
        <div className="ask-clear-field">
          <span id="ask-clear-scope">{t('clear-all.portee')}</span>
          <Select labelledBy="ask-clear-scope" value={scope} onChange={onScope} options={sheet.scopes.map((entry) => ({ value: entry.scope, label: entry.label }))} />
        </div>
      )}
      <ul className="ask-clear-boxes">
        {rows.map((row) => (
          <li key={row.box}>
            <label className="lu lu-check">
              <input type="checkbox" checked={ticked[row.box]} disabled={bounded && row.box !== 'history'} onChange={(event) => onTick(row.box, event.target.checked)} />
              <span>
                <strong>{row.name}</strong>
                <small>{row.detail}</small>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="lu-help">{shown.note}</p>
      <p className="lu-help">{bounded ? t('clear-all.note-periode') : t('clear-all.note-tout')}</p>
    </div>
  )
}
