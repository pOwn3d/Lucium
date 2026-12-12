// "Quoi de neuf": what this version changed, from the changelog shipped with the application, one tab per heading of the changelog. Opened by
// an update (once per version), then with "Ne plus montrer" (the function goes off, and a notice offers to undo it), or by Aide › Nouveautés. Nothing is fetched.

import { useState } from 'react'
import type { NewsKind, NewsSection, WhatsNewSheet as Sheet } from '@shared/whats-new'
import { api } from './api'
import { DISCOVER_REQUEST } from '@shared/discover'
import { formatLocale, t, type MessageKey } from '@shared/i18n'
import { sideTabKeys } from './radio-keys'
import './whats-new.css'

const KIND_LABELS: Readonly<Record<NewsKind, MessageKey>> = {
  added: 'whats-new.rubrique-ajouts',
  changed: 'whats-new.rubrique-changements',
  deprecated: 'whats-new.rubrique-depreciations',
  removed: 'whats-new.rubrique-suppressions',
  fixed: 'whats-new.rubrique-corrections',
  security: 'whats-new.rubrique-securite',
  limits: 'whats-new.rubrique-limites',
  other: 'whats-new.rubrique-autres'
}

// An `other` section keeps the heading the changelog gave it; lines with no heading have none.
const label = (section: NewsSection): string => (section.kind === 'other' && section.name ? section.name : t(KIND_LABELS[section.kind]))

// Noon UTC: the day of the changelog must not slide with the time zone of the machine.
const day = (date: string): string => new Intl.DateTimeFormat(formatLocale('en-GB'), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

/** The sheet as it is drawn from what it is given. */
export function WhatsNewView({ sheet, onClose, onNever, onDiscover }: { sheet: Sheet; onClose: () => void; onNever: () => void; onDiscover?: () => void }) {
  const [selected, setSelected] = useState(0)
  const section = sheet.sections[selected]
  const body = (
    <>
      {selected === 0 && sheet.intro && <p className="news-intro">{sheet.intro}</p>}
      {section ? (
        <ul className="news-points">
          {section.points.map((point, index) => (
            // Two lines of a changelog can start the same way: the position keeps them apart.
            <li key={`${index}-${point.title}`}>
              <b>{point.title}</b>
              {point.text && <span>{point.text}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="news-empty">{t('whats-new.aucune-note-pour-cette-version')}</p>
      )}
    </>
  )
  return (
    <div className="card news" role="dialog" aria-modal="true" aria-labelledby="news-title" aria-describedby="news-lead">
      <div className="news-side">
        <h2 id="news-title">{t('whats-new.nouveautes-d-lucium-version', { version: sheet.version })}</h2>
        {sheet.date && <p className="news-date">{day(sheet.date)}</p>}
        {section && (
          <div className="news-tabs" role="tablist" aria-orientation="vertical" aria-label={t('whats-new.rubriques')} onKeyDown={sideTabKeys}>
            {sheet.sections.map((one, index) => (
              <button type="button" key={index} id={`news-tab-${index}`} role="tab" aria-selected={index === selected} aria-controls="news-panel" tabIndex={index === selected ? 0 : -1} onClick={() => setSelected(index)}>
                {label(one)}
                <span className="news-count">{one.points.length}</span>
              </button>
            ))}
          </div>
        )}
        <div className="news-links">
          {onDiscover && section && (
            <button type="button" className="news-quiet news-discover" onClick={onDiscover}>
              {t('discover.lien-nouveautes')}
            </button>
          )}
          {sheet.fromUpdate && (
            <button type="button" className="news-quiet news-never" onClick={onNever}>
              {t('whats-new.ne-plus-montrer')}
            </button>
          )}
        </div>
      </div>
      <div className="news-main">
        {/* The key starts each tab at its top: the scroll of the one left behind means nothing in the next. */}
        {section ? (
          <div className="news-body" key={selected} id="news-panel" role="tabpanel" aria-labelledby={`news-tab-${selected}`} tabIndex={0}>
            {body}
          </div>
        ) : (
          <div className="news-body">{body}</div>
        )}
        <div className="news-foot">
          <p className="news-lead" id="news-lead">
            {sheet.fromUpdate ? t('whats-new.mise-a-jour-installee-lu-dans-un-fichier-livre') : t('whats-new.lu-dans-un-fichier-livre-avec-l-application')}
          </p>
          <button type="button" className="button primary" onClick={onClose} autoFocus>
            {t('translate.close')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function WhatsNewSheet({ sheet }: { sheet: Sheet }) {
  const act = api()
  return <WhatsNewView sheet={sheet} onClose={() => act.closeOverlay()} onNever={() => act.whatsNewDismiss()} onDiscover={() => act.openOverlay(DISCOVER_REQUEST)} />
}
