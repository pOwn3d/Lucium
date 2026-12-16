// "Quoi de neuf": what this version changed, from the changelog shipped with the application, one segment per heading of the changelog. Opened by
// an update (once per version), then with "Ne plus montrer" (the function goes off, and a notice offers to undo it), or by Aide › Nouveautés. Nothing is fetched.
// The sheet of the redesign: the large one (880 px), the icon `update`, the date in place of a counter, a filter of the headings at the right of the
// header (every heading by default, each with its title in the text), « Voir dans Découvrir Lucium » at the left of the foot and « Fermer » at the right.

import { useLayoutEffect, useRef, useState } from 'react'
import type { NewsKind, NewsSection, WhatsNewSheet as Sheet } from '@shared/whats-new'
import { api, useSnapshot } from './api'
import { DISCOVER_REQUEST } from '@shared/discover'
import { formatLocale, t, type MessageKey } from '@shared/i18n'
import { Button, Switch } from './ui/controls'
import { Select } from './ui/Select'
import { Sheet as SheetFrame } from './ui/surfaces'
import './whats-new.css'

/** The version that brings the search in the text of the pages: who updates to it does not see the welcome, and is offered the same switch here (Y06). */
export const PAGE_TEXT_NEWS_VERSION = '1.1.22'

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

/** The value of the filter that shows every heading. */
const ALL = -1

/** The sheet as it is drawn from what it is given. */
export function WhatsNewView({ sheet, onClose, onNever, onDiscover, pageText }: { sheet: Sheet; onClose: () => void; onNever: () => void; onDiscover?: () => void; pageText?: { on: boolean; set: (on: boolean) => void } }) {
  const [selected, setSelected] = useState(ALL)
  const shown = selected === ALL ? sheet.sections : sheet.sections.filter((_, index) => index === selected)
  const changes = useRef<HTMLDivElement>(null)
  // Each choice starts at its top: the scroll of the one left behind means nothing in the next. The body of the sheet is what scrolls.
  useLayoutEffect(() => {
    if (changes.current?.parentElement) changes.current.parentElement.scrollTop = 0
  }, [selected])
  return (
    <SheetFrame
      width={880}
      name="whats-new"
      icon="update"
      title={t('whats-new.nouveautes-d-lucium-version', { version: sheet.version })}
      {...(sheet.date ? { count: day(sheet.date) } : {})}
      tools={
        // One heading is no choice: nothing to filter.
        sheet.sections.length > 1 && (
          <Select<number> label={t('whats-new.rubriques')} value={selected} onChange={setSelected} options={[{ value: ALL, label: t('whats-new.toutes-les-rubriques') }, ...sheet.sections.map((one, index) => ({ value: index, label: label(one) }))]} />
        )
      }
      footStart={
        <>
          {onDiscover && sheet.sections.length > 0 && (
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
        <Button variant="secondary" type="submit" autoFocus>
          {t('translate.close')}
        </Button>
      }
      onCancel={onClose}
      onSubmit={onClose}
    >
      {/* The key starts each choice afresh. */}
      <div className="news-body" ref={changes} key={selected} aria-describedby="news-lead">
        {selected === ALL && sheet.intro && <p className="news-intro">{sheet.intro}</p>}
        {selected === ALL && pageText && sheet.fromUpdate && sheet.version === PAGE_TEXT_NEWS_VERSION && (
          <div className="news-offer">
            <span>
              <b>{t('page-text.retrouver-une-page')}</b>
              <span>{t('page-text.retrouver-une-page-aide')}</span>
            </span>
            <Switch label={t('page-text.retrouver-une-page')} checked={pageText.on} onChange={pageText.set} />
          </div>
        )}
        {shown.length === 0 && <p className="news-empty">{t('whats-new.aucune-note-pour-cette-version')}</p>}
        {shown.map((section, at) => (
          // Two sections of a changelog can carry the same heading: the position keeps them apart.
          <section key={`${at}-${label(section)}`} aria-label={label(section)}>
            {label(section) && <h3 className="news-heading">{label(section)}</h3>}
            <ul className="news-points">
              {section.points.map((point, index) => (
                // Two lines of a changelog can start the same way: the position keeps them apart.
                <li key={`${index}-${point.title}`}>
                  <b>{point.title}</b>
                  {point.text && <span>{point.text}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="news-lead" id="news-lead">
          {sheet.fromUpdate ? t('whats-new.mise-a-jour-installee-lu-dans-un-fichier-livre') : t('whats-new.lu-dans-un-fichier-livre-avec-l-application')}
        </p>
      </div>
    </SheetFrame>
  )
}

export function WhatsNewSheet({ sheet }: { sheet: Sheet }) {
  const act = api()
  const on = useSnapshot()?.state.settings.pageContentIndex === true
  const set = (value: boolean) => void act.dispatch({ type: 'settings/update', patch: { pageContentIndex: value } })
  return <WhatsNewView pageText={{ on, set }} sheet={sheet} onClose={() => act.closeOverlay()} onNever={() => act.whatsNewDismiss()} onDiscover={() => act.openOverlay(DISCOVER_REQUEST)} />
}
