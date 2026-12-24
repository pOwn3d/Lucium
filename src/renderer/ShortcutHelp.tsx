import { Fragment, useId, useMemo, useState, type ReactNode } from 'react'
import { t } from '@shared/i18n'
import { shortcutSheet, type HelpContext } from '@shared/shortcut-help'
import { platformOf } from '@shared/platform'
import { privateEntryButtons } from '@shared/private-window'
import { api, useSnapshot } from './api'
import { Button, SearchField } from './ui/controls'
import { Icon } from './ui/Icon'
import { EmptyState, Sheet } from './ui/surfaces'
import './templates/primitives.css'
import './shortcut-help.css'
import { settingsPath } from '@shared/settings-path'

/** The icon before the title of a context, from the family of the interface (src/renderer/ui/icons). */
const CONTEXT_ICON: Record<HelpContext, string> = { tabs: 'tab', spaces: 'space', page: 'document', window: 'window', bar: 'bolt' }

/** Highlights the part of a label the search matched (case and accents ignored), without ever writing the label as HTML. */
function marked(label: string, query: string): ReactNode {
  const needle = query.trim()
  if (!needle) return label
  const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  // The folded text has the length of the original only when no letter lost or gained a mark; otherwise the label is shown whole.
  const folded = plain(label)
  const at = folded.length === label.length ? folded.indexOf(plain(needle)) : -1
  if (at < 0) return label
  return (
    <>
      {label.slice(0, at)}
      <mark>{label.slice(at, at + needle.length)}</mark>
      {label.slice(at + needle.length)}
    </>
  )
}

/**
 * The sheet of the shortcuts (⌘/), the sheet of the redesign (design handoff § 9, plate KS01): 760 px, the icon `keyboard`, a search in the header, « Modifier les raccourcis… » on the left
 * of the foot and « Fermer » on the right. It lists the thirty or so keys worth knowing, by context. A key the user changed in Réglages is marked with
 * a dot and its default crossed out (the colour is never the only sign); a key whose function is switched off says so. The list is read from the bindings
 * in force (`shared/shortcut-help.ts`), so it cannot give a key that is no longer the one.
 */
export function ShortcutHelp() {
  const snapshot = useSnapshot()
  const [query, setQuery] = useState('')
  const listId = useId()
  const settings = snapshot?.state.settings
  const platform = platformOf(snapshot?.platform)
  const privateWindow = snapshot?.private === true
  const sheet = useMemo(
    () => (settings ? shortcutSheet(settings.keyBindings, { tabSearch: settings.tabSearch, tabGrid: settings.tabGrid, shortcutHelp: settings.shortcutHelp, tabCycleRecent: settings.tabCycleRecent, notes: settings.notes, privateTabs: privateEntryButtons(settings, privateWindow).tab }, platform, query) : null),
    [settings, privateWindow, platform, query]
  )
  if (!snapshot || !sheet) return null

  const leave = (): void => api().closeOverlay()
  const edit = (): void => {
    api().closeOverlay()
    api().openOverlay({ panel: 'settings', pane: 'keyboard', anchor: 'shortcuts' })
  }

  return (
    <Sheet
      width={760}
      name="shortcuts"
      icon="keyboard"
      title={t('shortcut-help.raccourcis-clavier')}
      tools={<SearchField label={t('shortcut-help.rechercher-un-raccourci-2')} placeholder={t('shortcut-help.chercher')} value={query} onChange={setQuery} autoFocus />}
      footStart={
        <Button variant="text" onClick={edit}>
          {t('shortcut-help.modifier')}
        </Button>
      }
      actions={
        // Not the submit button of the form: Return in the search must not close the sheet.
        <Button onClick={leave}>
          {t('templates.fermer')}
        </Button>
      }
      // Escape empties the search first, then closes the sheet.
      onCancel={() => (query ? setQuery('') : leave())}
    >
      {/* One stop of Tab for the whole list, which the arrows then scroll: a row does nothing, so it is not a stop. */}
      <div className="sk-cols" tabIndex={0} role="group" aria-label={t('shortcut-help.raccourcis-clavier')}>
        {sheet.groups.map((group) => (
          <section key={group.context} className="sk-group" aria-labelledby={`${listId}-${group.context}`}>
            <h3 id={`${listId}-${group.context}`}>
              <Icon name={CONTEXT_ICON[group.context]} />
              {group.title}
            </h3>
            <ul>
              {group.rows.map((row) => (
                <li key={row.id} className={`sk-row${row.custom ? ' custom' : ''}${row.note && !row.custom ? ' note' : ''}`}>
                  <span className="sk-label">
                    {marked(row.label, query)}
                    {row.note && <small>{row.note}</small>}
                  </span>
                  {row.custom && (
                    <>
                      <span className="sk-dot" aria-hidden="true" />
                      {row.was && <del className="sk-was">{row.was}</del>}
                      <span className="sk-sr">{row.was ? t('shortcut-help.personnalise-avant', { keys: row.was }) : t('shortcut-help.personnalise')}</span>
                    </>
                  )}
                  <span className="sk-keys">
                    {row.keys.map((key, i) => (
                      <Fragment key={`${key}${i}`}>{key === '…' ? <span className="sk-gap">…</span> : <kbd className="tk-kbd">{key}</kbd>}</Fragment>
                    ))}
                  </span>
                  {row.also.length > 0 && (
                    <>
                      <span className="sk-or">{t('shortcut-help.ou')}</span>
                      <span className="sk-keys sk-also">
                        {row.also.map((key, i) => (
                          <Fragment key={`${key}${i}`}>{key === '…' ? <span className="sk-gap">…</span> : <kbd className="tk-kbd">{key}</kbd>}</Fragment>
                        ))}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {sheet.shown === 0 && (
          <div className="sk-empty">
            <EmptyState
              icon="search"
              title={t('shortcut-help.aucun-raccourci-pour', { query: query.trim() })}
              action={
                <Button onClick={edit}>
                  {t('shortcut-help.voir-les-n-raccourcis', { count: sheet.total })}
                </Button>
              }
            >
              {t('shortcut-help.essayez-un-autre-mot')}
            </EmptyState>
          </div>
        )}
      </div>
      {/* What the dot and the triangle mean: it was the foot of the sheet, whose foot now holds the actions. */}
      <p className="sk-legends">
        <span className="sk-legend">
          <i className="sk-dot" aria-hidden="true" /> {t('shortcut-help.modifie-dans-reglages', { settingsPath: settingsPath('shortcuts') })}
        </span>
        <span className="sk-legend off">{t('shortcut-help.depend-d-un-reglage')}</span>
      </p>
    </Sheet>
  )
}
