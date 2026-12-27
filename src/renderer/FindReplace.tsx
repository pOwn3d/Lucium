import { useEffect, useRef, useState } from 'react'
import { FIND_REPLACE_PANEL } from '@shared/ipc'
import { api, useSnapshot } from './api'
import './find-replace.css'


/**
 * Edit › Find › Find and Replace. The field and the counter are those of the find panel (same search in the page); a second field and
 * two buttons rewrite the matches that sit in text fields and editable regions, the only places a page lets the user change.
 */
export function FindReplace() {
  const snapshot = useSnapshot()
  const act = api()
  // A search already under way (Use Selection to Find, or Find before Find and Replace) is the one shown.
  const [text, setText] = useState('')
  const [replacement, setReplacement] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  // The last replacement asked could not be made (the request failed): said until another one is asked.
  const [failed, setFailed] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // The second line can be folded away.
  const [replacing, setReplacing] = useState(true)
  // Whether the page has a field to replace in; the reminder is said only when it has none. Unknown (null) until the page has answered.
  const [editable, setEditable] = useState<boolean | null>(null)
  const typed = useRef(false)

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  useEffect(() => {
    let stale = false
    api()
      .findEditable()
      .then(
        (found) => {
          if (!stale) setEditable(found)
        },
        // Unknown: the reminder stays off rather than say something that may be false.
        (error: unknown) => console.warn('[find] the page could not be asked for its fields:', error instanceof Error ? error.name : typeof error)
      )
    return () => {
      stale = true
    }
  }, [])
  const known = snapshot?.find?.text
  useEffect(() => {
    if (!typed.current && known) setText(known)
  }, [known])

  const find = snapshot?.find
  const matches = find?.matches ?? 0
  const searching = text !== ''
  // The whole words are said only when asked: the search stays Chromium's own otherwise.
  const options = { matchCase, ...(wholeWord ? { wholeWord } : {}) }
  const step = (forward: boolean) => act.find(text, { next: true, forward, ...options })
  const replace = async (all: boolean) => {
    if (!searching) return
    // How many were replaced is said by a notice at the foot of the sidebar (the panel has no room for a line of its own).
    setFailed(false)
    try {
      await act.findReplace({ query: text, replacement, all, ...options })
    } catch (error) {
      // No notice comes when the request itself fails: the panel says it, beside the buttons.
      console.error('[find] the replacement could not be made:', error)
      setFailed(true)
      return
    }
    // The search is run again: the occurrences that were replaced are no longer there.
    act.find(text, options)
  }

  return (
    <div className="fr-host">
      <div
        className="fr"
        role="search"
        aria-label={t('menu.trouver-et-remplacer')}
        style={{ '--fr-shadow': `${FIND_REPLACE_PANEL.shadow}px`, width: FIND_REPLACE_PANEL.width, maxHeight: FIND_REPLACE_PANEL.height } as React.CSSProperties}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            act.closeOverlay()
          }
        }}
      >
        <div className="fr-line">
          <button className="fr-btn fr-fold" title={t('find-replace.afficher-le-remplacement')} aria-label={t('find-replace.afficher-le-remplacement')} aria-expanded={replacing} onClick={() => setReplacing(!replacing)}>
            <SizedIcon name={replacing ? 'chevron' : 'chevron-right'} size={11} />
          </button>
          <span className="fr-icon">
            <SizedIcon name="search" size={13} />
          </span>
          <input
            ref={input}
            className="fr-input"
            value={text}
            placeholder={t('menu.rechercher-2')}
            aria-label={t('menu.rechercher')}
            spellCheck={false}
            onChange={(e) => {
              typed.current = true
              setText(e.target.value)
              act.find(e.target.value, options)
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              if (searching) step(!e.shiftKey)
            }}
          />
          {/* Empty with nothing typed: « 0 sur 0 » took the room of the field's hint and cut it. */}
          <span className="fr-count" aria-live="polite">{searching ? t('find-replace.position', { current: find?.ordinal ?? 0, total: matches }) : ''}</span>
          <button
            className={`fr-btn fr-option ${matchCase ? 'on' : ''}`}
            title={t('find-replace.respecter-la-casse')}
            aria-label={t('find-replace.respecter-la-casse')}
            aria-pressed={matchCase}
            onClick={() => {
              setMatchCase(!matchCase)
              if (searching) act.find(text, { ...options, matchCase: !matchCase })
            }}
          >
            Aa
          </button>
          <button
            className={`fr-btn fr-option fr-word ${wholeWord ? 'on' : ''}`}
            title={t('find-replace.pastille-mot')}
            aria-label={t('find-replace.pastille-mot')}
            aria-pressed={wholeWord}
            onClick={() => {
              setWholeWord(!wholeWord)
              if (searching) act.find(text, { matchCase, ...(wholeWord ? {} : { wholeWord: true }) })
            }}
          >
            ab|
          </button>
          <button className="fr-btn" title={t('panels.occurrence-precedente')} aria-label={t('panels.occurrence-precedente')} disabled={matches === 0} onMouseDown={(e) => e.preventDefault()} onClick={() => step(false)}>
            <SizedIcon name="chevron-up" size={11} />
          </button>
          <button className="fr-btn" title={t('panels.occurrence-suivante')} aria-label={t('panels.occurrence-suivante')} disabled={matches === 0} onMouseDown={(e) => e.preventDefault()} onClick={() => step(true)}>
            <SizedIcon name="chevron" size={11} />
          </button>
          <button className="fr-btn" title={t('cmd.fermer-echap')} aria-label={t('cmd.fermer-echap')} onClick={() => act.closeOverlay()}>
            <SizedIcon name="close" size={10} />
          </button>
        </div>
        {replacing && (
          <div className="fr-line">
            <input
              className="fr-input fr-replacement"
              value={replacement}
              placeholder={t('find-replace.remplacer-par')}
              aria-label={t('find-replace.remplacer-par-2')}
              spellCheck={false}
              onChange={(e) => setReplacement(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                void replace(e.altKey)
              }}
            />
            {failed && (
              <span className="fr-failure" role="alert">
                {t('find-replace.remplacement-impossible')}
              </span>
            )}
            <button className="fr-text" disabled={!searching || matches === 0} onClick={() => void replace(false)} title={t('find-replace.remplacer-la-prochaine-occurrence')}>
              {t('find-replace.remplacer')}
            </button>
            <button className="fr-text" disabled={!searching || matches === 0} onClick={() => void replace(true)} title={t('find-replace.remplacer-toutes-les-occurrences')} aria-label={t('find-replace.tout-remplacer')}>
              {matches > 0 ? t('find-replace.tout-nombre', { count: matches }) : t('history-days.tout')}
            </button>
          </div>
        )}
        {editable === false && (
          <div className="fr-line fr-options">
            <span className="fr-limit">{t('find-replace.champs-modifiables')}</span>
          </div>
        )}
      </div>
    </div>
  )
}

import { t } from '@shared/i18n'
import { SizedIcon } from './ui/SizedIcon'