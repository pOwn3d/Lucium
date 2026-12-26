import { useEffect, useRef, useState } from 'react'
import type { ExtensionReviewRequest, PermissionLevel } from '@shared/extension-review'
import type { KeyEventLike } from '@shared/confirm-box'
import { PERMISSION_ARM_MS } from '@shared/permissions'
import { settingsPath } from '@shared/settings-path'
import { api } from './api'
import { focusNextIn } from './templates/useFocusScope'
import { Button, Checkbox, Tag } from './ui/controls'
import { Banner, Sheet } from './ui/surfaces'
import './extension-review.css'
import { t, tp } from '@shared/i18n'

const LEVEL_LABEL: Record<PermissionLevel, string> = { get broad() { return t('extension-review.acces-etendu') }, get sensitive() { return t('extension-review.sensible') }, normal: '' }

/** What hears the keys of the sheet: the window, before anything below the sheet. */
interface KeyTarget {
  addEventListener(type: 'keydown', listener: (event: KeyEventLike) => void, capture: true): void
  removeEventListener(type: 'keydown', listener: (event: KeyEventLike) => void, capture: true): void
}

/**
 * The keys that belong to the sheet while it is open, wherever the focus is. Escape refuses. Tab goes round the parts of the sheet (backwards with
 * Shift) and comes back into it from outside: the sheet says it is modal (`aria-modal`), and the host under its dimmed layer keeps its controls in
 * the tab order, so without this a Tab would reach them, and a Space typed there would act on what the person cannot see. Every other key is left
 * alone: Return presses the button that has the focus. Answers what takes the listener away.
 */
export function listenReviewKeys(target: KeyTarget, sheet: { box(): HTMLElement | null; active(): Element | null; refuse(): void }): () => void {
  const onKey = (event: KeyEventLike): void => {
    if (event.key !== 'Escape' && event.key !== 'Tab') return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.key === 'Escape') return sheet.refuse()
    const box = sheet.box()
    if (box) focusNextIn(box, sheet.active(), event.shiftKey === true)
  }
  target.addEventListener('keydown', onKey, true)
  return () => target.removeEventListener('keydown', onKey, true)
}

/**
 * The sheet that comes before an extension of the Chrome Web Store is installed or updated: what its package asks for, in plain words,
 * the wide permissions first. It is drawn from the manifest of the package that was downloaded, never from what the store page claims.
 * The same sheet asks before an installed extension is granted a permission its manifest lists as facultative (`optional`): only what it asks for is listed.
 * Design handoff § 14: a sheet of 460 px, a tag for the rows that are broad or sensitive, the profile it holds for, « Refuser » and « Autoriser ».
 * Escape refuses. Return presses the button that has the focus, which starts on the refusal: a stray key press cannot accept. Tab stays inside the sheet.
 * The last line says where the extension is switched off afterwards.
 */
export function ExtensionReview({ request }: { request: ExtensionReviewRequest }) {
  const { review, mode } = request
  const act = api()
  // The main process ignores a yes to an optional permission for PERMISSION_ARM_MS (browser-dialogs.ts): the button says so meanwhile. It is
  // `aria-disabled`, not `disabled`, so that it keeps the focus the sheet gives it. The wait is counted for each question.
  const [armedFor, setArmedFor] = useState<string | null>(null)
  // « Laisser piloter le proxy »: ticked, for each question, until the person takes the tick off. A yes with it waits like an optional permission.
  const offered = request.proxy?.heldBy === null
  const [untickedFor, setUntickedFor] = useState<string | null>(null)
  const proxy = untickedFor !== request.id
  const armed = (mode !== 'optional' && !offered) || armedFor === request.id
  useEffect(() => {
    const timer = setTimeout(() => setArmedFor(request.id), PERMISSION_ARM_MS)
    return () => clearTimeout(timer)
  }, [request.id])
  const answer = (allow: boolean) => {
    if (allow && !armed) return
    if (offered) act.answerExtensionReview(request.id, allow, allow && proxy)
    else act.answerExtensionReview(request.id, allow)
  }
  // The keys go round the whole sheet, its foot included: the sheet is found from a mark in the body.
  const mark = useRef<HTMLDivElement>(null)

  // Escape and Tab belong to the sheet while it is open, wherever the focus is. Where the focus starts is the sheet's own rule: the button marked
  // `autoFocus` below, the refusal, so that a stray key press cannot accept.
  useEffect(() => listenReviewKeys(window, { box: () => mark.current?.closest<HTMLElement>('.lu-sheet') ?? null, active: () => document.activeElement, refuse: () => act.answerExtensionReview(request.id, false) }), [act, request.id])

  const title = mode === 'update' ? t('extension-review.mettre-a-jour-name', { name: review.name }) : mode === 'optional' ? t('extension-review.autoriser-name', { name: review.name }) : t('extension-review.ajouter-name-a-lucium', { name: review.name })
  const { sites } = review
  const intro =
    mode === 'update'
      ? t('extension-review.la-version-version-demande-des-acces-que-la', { version: review.version })
      : mode === 'optional'
        ? t('extension-review.cette-extension-demande-en-plus-de-ce-qu-elle-a-deja')
        : sites.scope === 'none'
          ? t('extension-review.cette-extension-pourra')
          : t('extension-review.elle-pourra-aussi')
  const nothing = review.permissions.length === 0 && sites.scope === 'none'
  // Every site is said once, by the answer to the question below. The warning stays when it says something else: what an update adds, or a wide permission.
  const warning = mode === 'install' && sites.scope === 'all' ? '' : review.warning
  // A refusal is « Refuser » when the sheet asks for a permission (§ 14); an installation or an update keeps « Annuler », since nothing was granted yet.
  const refuseLabel = mode === 'optional' ? t('permissions.refuser') : t('confirm-box.annuler')
  const allowLabel = mode === 'update' ? t('passwords-panel.mettre-a-jour') : mode === 'optional' ? t('permissions.autoriser') : t('extension-review.ajouter-l-extension')
  // The level is told by its word, never by its colour alone.
  const levelTag = (level: PermissionLevel) => (level === 'broad' ? <Tag tone="danger">{LEVEL_LABEL.broad}</Tag> : level === 'sensitive' ? <Tag tone="attention">{LEVEL_LABEL.sensitive}</Tag> : null)
  // The names a manifest writes are for who wants them: they are folded, with the patterns of the sites and the permissions that may be asked for later.
  const optional = review.optionalCount > 0 ? tp('extension-review.autorisations-facultatives-demandees-plus-tard', review.optionalCount) : ''
  const listed = sites.scope === 'none' ? [] : sites.patterns
  const patterns = listed.join('  ') + (sites.scope !== 'none' && sites.count > listed.length ? `  ${t('extension-review.et-count-autres', { count: sites.count - listed.length })}` : '')
  const details = review.permissions.length > 0 || listed.length > 0 || optional !== ''

  return (
    <Sheet
      width={460}
      name="extension-review"
      icon="puzzle"
      title={title}
      onCancel={() => answer(false)}
      actions={
        <>
          <Button dataAction="refuse" autoFocus onClick={() => answer(false)}>
            {refuseLabel}
          </Button>
          <Button dataAction="allow" variant="primary" disabled={!armed} onClick={() => answer(true)}>
            {allowLabel}
          </Button>
        </>
      }
    >
      <div ref={mark} className="ext-review">
        <div className="ext-head">
          {request.icon ? <img className="ext-icon" src={request.icon} alt="" width={40} height={40} /> : <div className="ext-icon ext-letter" aria-hidden="true">{review.name.slice(0, 1).toUpperCase()}</div>}
          {/* An extension that asks for more may come from a folder: only the sheets of the store name it. */}
          <p className="ext-sub">
            {mode === 'optional'
              ? t('extension-review.version-version', { version: review.version })
              : mode === 'install'
                ? `${t('extension-review.version-chrome-web-store', { version: review.version })} · ${t('extension-review.profil-profile-seulement', { profile: request.profile })}`
                : t('extension-review.version-chrome-web-store', { version: review.version })}
          </p>
        </div>
        {review.description && <p className="ext-description">{review.description}</p>}
        {warning && <Banner gravity="danger">{warning}</Banner>}
        {/* An update or a permission asked for later lists only what is added: said first, over the sites too, so that they are not read as the whole list. */}
        {mode !== 'install' && <p className="ext-intro">{intro}</p>}
        {sites.scope !== 'none' && (
          <>
            {/* A statement and not a choice (decision of the project lead, 24 December 2026): `loadExtension` of Electron 45 takes no limit on the sites, and a box that holds nothing would be worse than none. */}
            {mode === 'install' && <p className="ext-intro ext-question">{t('extension-review.sur-quels-sites')}</p>}
            <ul className="ext-list">
              <li className={sites.scope === 'all' ? 'ext-broad' : 'ext-sensitive'}>
                <span className="ext-what">{sites.scope === 'all' ? t('extension-review.sur-tous-les-sites') : sites.line}</span>
                {sites.scope === 'all' && <small className="ext-explain">{t('extension-review.toutes-les-pages-mots-de-passe-compris')}</small>}
              </li>
            </ul>
            <p className="ext-foot ext-limit">{t('extension-review.pas-de-limite-au-clic')}</p>
          </>
        )}
        {(review.permissions.length > 0 || nothing) && (
          <>
            {mode === 'install' && <p className="ext-intro">{intro}</p>}
            <ul className="ext-list" aria-label={t('extension-review.autorisations-demandees')}>
              {review.permissions.map((permission) => (
                <li key={permission.id} className={`ext-${permission.level}`}>
                  <span className="ext-what">{permission.label}</span>
                  {levelTag(permission.level)}
                </li>
              ))}
              {nothing && <li className="ext-normal">{t('extension-review.aucune-autorisation-particuliere')}</li>}
            </ul>
          </>
        )}
        {details && (
          <details className="ext-details">
            <summary>{review.optionalCount > 0 ? tp('extension-review.details-techniques-facultatives', review.optionalCount) : t('extension-review.details-techniques')}</summary>
            {review.permissions.map((permission) => (
              <small key={permission.id} className="ext-patterns">{permission.id}</small>
            ))}
            {listed.length > 0 && <small className="ext-patterns">{patterns}</small>}
            {optional !== '' && <p className="ext-foot">{optional}</p>}
          </details>
        )}
        {offered && (
          <div className="ext-proxy">
            <Checkbox label={t('extpage.laisser-piloter-le-proxy')} checked={proxy} onChange={(checked) => setUntickedFor(checked ? null : request.id)} />
            <small>{t('extpage.tout-le-trafic-de-ce-profil-passera')}</small>
          </div>
        )}
        {request.proxy && request.proxy.heldBy !== null && <p className="ext-foot ext-proxy-held">{t('extpage.proxy-deja-pilote-par-name', { name: request.proxy.heldBy })}</p>}
        <p className="ext-foot ext-off">{t('extension-review.desactiver-ensuite', { settingsPath: settingsPath('extensions') })}</p>
        {mode === 'optional' && <p className="ext-foot ext-held">{t('extension-review.l-autorisation-vaudra-pour-le-profil-profile', { profile: request.profile })}</p>}
      </div>
    </Sheet>
  )
}
