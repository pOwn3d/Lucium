// "Quoi de neuf": what this version changed, from the changelog shipped with the application, one segment per heading of the changelog. Opened by
// an update (once per version), then with "Ne plus montrer" (the function goes off, and a notice offers to undo it), or by Aide › Nouveautés. Nothing is fetched.
// The sheet of the redesign (design handoff § 9): 720 px, the icon `update`, the date in place of a counter, the headings as a segmented selector (a drop-down
// beyond five, § 4.3), « Voir dans Découvrir Lucium » at the left of the foot and « Fermer » at the right.

import { useLayoutEffect, useRef, useState } from 'react'
import type { NewsKind, NewsSection, WhatsNewSheet as Sheet } from '@shared/whats-new'
import { api } from './api'
import { DISCOVER_REQUEST } from '@shared/discover'
import { formatLocale, t, type MessageKey } from '@shared/i18n'
import { Button, Segmented } from './ui/controls'
import { Sheet as SheetFrame } from './ui/surfaces'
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

/** The segmented selector holds two to five segments (§ 4.3): beyond that the headings are a drop-down. */
const MOST_SEGMENTS = 5

/** The sheet as it is drawn from what it is given. */
export function WhatsNewView({ sheet, onClose, onNever, onDiscover }: { sheet: Sheet; onClose: () => void; onNever: () => void; onDiscover?: () => void }) {
  const [selected, setSelected] = useState(0)
  const section = sheet.sections[selected]
  const changes = useRef<HTMLDivElement>(null)
  // Each heading starts at its top: the scroll of the one left behind means nothing in the next. The body of the sheet is what scrolls.
  useLayoutEffect(() => {
    if (changes.current?.parentElement) changes.current.parentElement.scrollTop = 0
  }, [selected])
  const options = sheet.sections.map((one, index) => ({ value: String(index), label: label(one) }))
  const heading = options[selected]
  return (
    <SheetFrame
      width={720}
      icon="update"
      title={t('whats-new.nouveautes-d-lucium-version', { version: sheet.version })}
      {...(sheet.date ? { count: day(sheet.date) } : {})}
      filters={
        // One heading is no choice: nothing to filter.
        sheet.sections.length > 1 &&
        (sheet.sections.length <= MOST_SEGMENTS ? (
          <Segmented label={t('whats-new.rubriques')} options={options} value={String(selected)} onChange={(value) => setSelected(Number(value))} />
        ) : (
          <select className="news-select" aria-label={t('whats-new.rubriques')} value={String(selected)} onChange={(event) => setSelected(Number(event.target.value))}>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ))
      }
      footStart={
        <>
          {onDiscover && section && (
            <Button variant="text" onClick={onDiscover}>
              {t('discover.lien-nouveautes')}
            </Button>
          )}
          {sheet.fromUpdate && (
            <Button variant="text" onClick={onNever}>
              {t('whats-new.ne-plus-montrer')}
            </Button>
          )}
        </>
      }
      actions={
        <Button variant="primary" type="submit" autoFocus>
          {t('translate.close')}
        </Button>
      }
      onCancel={onClose}
      onSubmit={onClose}
    >
      {/* The key starts each heading afresh. With no note there is no heading to name the region. */}
      <div className="news-body" ref={changes} key={selected} {...(section && heading ? { role: 'region', 'aria-label': heading.label } : {})} aria-describedby="news-lead">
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
        <p className="news-lead" id="news-lead">
          {sheet.fromUpdate ? t('whats-new.mise-a-jour-installee-lu-dans-un-fichier-livre') : t('whats-new.lu-dans-un-fichier-livre-avec-l-application')}
        </p>
      </div>
    </SheetFrame>
  )
}

export function WhatsNewSheet({ sheet }: { sheet: Sheet }) {
  const act = api()
  return <WhatsNewView sheet={sheet} onClose={() => act.closeOverlay()} onNever={() => act.whatsNewDismiss()} onDiscover={() => act.openOverlay(DISCOVER_REQUEST)} />
}
