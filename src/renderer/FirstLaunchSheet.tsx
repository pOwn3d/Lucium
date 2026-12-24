import { useEffect, useState } from 'react'
import { canUndoImport, categoryLabel, defaultCategories, importSource, type ImportCategory, type ImportReport, type ImportSourceInfo } from '@shared/import-sources'
import { adsBlockingOn } from '@shared/privacy-dashboard'
import type { Settings } from '@shared/model'
import { api, useSnapshot } from './api'
import { FIRST_LAUNCH_COLORS, NO_CHOICES, firstLaunchActions, firstLaunchRequest, runFirstLaunchImport, type FirstLaunchChoices, type FirstLaunchColor } from './first-launch'
import { t } from '@shared/i18n'
import { DISCOVER_REQUEST } from '@shared/discover'
import { Button, Segmented, Switch } from './ui/controls'
import { Select } from './ui/Select'
import { Sheet } from './ui/surfaces'
import './first-launch.css'

/** The three steps of the guide (design handoff § 11): « Étape {i} sur {n} » and one segment for each. */
const STEPS = 3

/** The name of a colour of the guide, as VoiceOver reads it and the tooltip shows it. */
const colorName = (id: FirstLaunchColor | null): string => {
  switch (id) {
    case null:
      return t('first-launch.couleur-actuelle')
    case 'persimmon':
      return t('first-launch.couleur-rouge')
    case 'bluegreen':
      return t('first-launch.couleur-bleu-vert')
    case 'deepviolet':
      return t('first-launch.couleur-violet')
    case 'sunburst':
      return t('first-launch.couleur-jaune')
  }
}

type Appearance = Settings['interfaceAppearance']

/**
 * First-launch guide: a form sheet of 520 px with three steps on a new profile (design handoff § 11, mockups T01 to T03).
 * The step and its progress are in the header; the main button holds the focus at every step, and the title of the step is announced.
 * Step 1: the browsers found on this Mac as radio rows, the one to take data from (or none), its profile and what to bring along.
 * Step 2: the appearance (a segmented selector), and the colour of the space on screen, named under the chips.
 * Step 3, « Vie privée » (mockup Y06): the blocker, the cookie banners, and the search in the text of the pages visited (off until turned on).
 * « Voir ce que Lucium sait faire » is offered at the last step.
 * The last button records the choices (settings, colour of the space) and runs the import chosen through the import service; « Plus tard »
 * records nothing. « Plus tard » is on the left of the foot, « Retour » and the main button on the right, each on one line.
 */
/** The main button of a step, the one the focus goes back to: « Retour » leaves the page at step 1, and its focus with it. */
const MAIN_ACTION = 'first-launch-main'

/** One choice of step 1: a radio the whole row answers for. The chosen row has the soft accent ground, its contour and a filled round mark: one mark, at the left. */
function ChoiceCard({ name, note, chosen, onChoose }: { name: string; note?: string; chosen: boolean; onChoose: () => void }) {
  return (
    <label className={`fl-card${chosen ? ' chosen' : ''}`}>
      <input type="radio" name="first-launch-source" checked={chosen} onChange={onChoose} />
      <span className="fl-mark" aria-hidden="true" />
      <span className="fl-card-name">
        {name}
        {note && <span className="fl-card-note">{note}</span>}
      </span>
    </label>
  )
}

export function FirstLaunchSheet() {
  const act = api()
  const snapshot = useSnapshot()
  const [step, setStep] = useState(1)
  const [sources, setSources] = useState<ImportSourceInfo[] | null>(null)
  const [choices, setChoices] = useState<FirstLaunchChoices>(NO_CHOICES)
  /** What the sheet is waiting for ('' when idle): the label of the main button while it does. */
  const [working, setWorking] = useState('')
  /** The answer of the import, once it ran: the sheet then shows it in place of the steps. */
  const [report, setReport] = useState<ImportReport | null>(null)
  const busy = working !== ''
  /** Why the last button did nothing, when the choices could not be recorded. */
  const [problem, setProblem] = useState('')
  // The last button is being answered: set at once, before the next draw, so that a second press that comes with the first starts nothing. One object for
  // the life of the sheet, changed in place (never drawn).
  const [running] = useState({ current: false })

  useEffect(() => {
    let live = true
    act.importSources().then(
      // The browsers found on this Mac; the sources that are only a file to choose stay in the import sheet of the menu.
      (list) => live && setSources(list.filter((source) => importSource(source.id)?.pickOnly !== true)),
      (error: unknown) => {
        console.warn('[first-launch] cannot list the browsers:', error)
        if (live) setSources([])
      }
    )
    return () => {
      live = false
    }
  }, [act])

  // The first step is focused by the sheet itself (`autoFocus`); after « Suivant » or « Retour » the focus goes back to the main button.
  const [opened] = useState({ step: 1 })
  useEffect(() => {
    if (opened.step === step) return
    opened.step = step
    document.querySelector<HTMLElement>(`[data-action="${MAIN_ACTION}"]`)?.focus()
  }, [step, opened])

  const settings = snapshot?.state.settings
  const appearance = choices.appearance ?? settings?.interfaceAppearance ?? 'auto'
  const blocker = choices.blocker ?? (settings ? adsBlockingOn(settings) : true)
  const banners = choices.cookieBanners ?? settings?.blockCookieBanners ?? true
  const pageText = choices.pageText ?? settings?.pageContentIndex ?? false
  const space = snapshot?.state.spaces.find((sp) => sp.id === snapshot.state.activeSpaceId)
  const source = sources?.find((s) => s.id === choices.source)
  const change = (patch: Partial<FirstLaunchChoices>) => setChoices((current) => ({ ...current, ...patch }))

  const choose = (next: ImportSourceInfo | null) =>
    change(next ? { source: next.id, profile: next.profiles[0]?.id, categories: defaultCategories(next) } : { source: null, profile: undefined, categories: [] })
  const toggle = (category: ImportCategory) => change({ categories: choices.categories.includes(category) ? choices.categories.filter((c) => c !== category) : [...choices.categories, category] })

  // « Plus tard » and Escape. Not while an import runs: it goes on in the main process, and a sheet closed then never shows what was brought in,
  // nor its « Annuler l'import ».
  const close = () => {
    if (!busy) act.closeOverlay()
  }
  // The end of the guide closes it: the menu and the Settings offer the questions that set up the rest.
  const done = close

  /** Runs one import request of the sheet and shows its answer; a failure of the request is shown the same way, and logged. */
  const importing = async (work: () => Promise<ImportReport>) => {
    setWorking(t('first-launch.import-en-cours'))
    try {
      setReport(await work())
    } catch (error) {
      console.warn('[first-launch] the import failed:', error)
      setReport({ ok: false, message: t('import-sheet.echec'), bookmarks: 0, folders: 0, history: 0, skipped: 0 })
    } finally {
      setWorking('')
    }
  }

  const finish = async (pick = false) => {
    if (busy || running.current) return
    running.current = true
    setProblem('')
    setWorking(t('first-launch.enregistrement'))
    try {
      if (snapshot) for (const action of firstLaunchActions(choices, snapshot.state)) await act.dispatch(action)
    } catch (error) {
      // Nothing is imported over choices that were not recorded: the sheet stays, says so, and the button works again.
      console.warn('[first-launch] the choices could not be recorded:', error)
      setProblem(t('first-launch.choix-non-enregistres'))
      setWorking('')
      running.current = false
      return
    }
    const request = firstLaunchRequest(choices)
    try {
      if (request) await importing(() => runFirstLaunchImport(act, pick ? { ...request, pick: true } : request))
    } finally {
      setWorking('')
      running.current = false
    }
    if (!request) done()
  }

  const request = firstLaunchRequest(choices)

  if (report) {
    return (
      <Sheet
        width={520}
        name="first-launch"
        busy={busy}
        icon="sparkle"
        title={t('first-launch.titre')}
        // The answer read, « Terminé » closes as Escape does.
        onCancel={close}
        actions={
          <>
            {report.needsDiskAccess && <Button onClick={() => act.openDiskAccessSettings()}>{t('import-sheet.ouvrir-reglages-systeme')}</Button>}
            {(report.needsDiskAccess || report.canPick) && (
              <Button disabled={busy} onClick={() => void finish(true)}>
                {t('import-sheet.choisir-le-fichier')}
              </Button>
            )}
            {canUndoImport(report) && (
              <Button disabled={busy} onClick={() => void importing(() => act.importUndo(report.undoToken!))}>
                {t('import-sheet.annuler-l-import')}
              </Button>
            )}
            <Button variant="primary" busy={busy} onClick={done}>
              {busy ? working : t('settings.termine')}
            </Button>
          </>
        }
      >
        <div className="lu-sheet-form">
          {/* « Choisir le fichier » records the choices again before it imports: said here too when that fails. */}
          {problem && (
            <p className="fl-problem" role="alert">
              {problem}
            </p>
          )}
          <p className={`fl-report ${report.ok ? 'ok' : 'failed'}`} role={report.ok ? 'status' : 'alert'}>
            {report.message}
          </p>
          {report.details && report.details.length > 0 && (
            <ul className="fl-details" aria-label={t('import-sheet.detail-de-l-import')}>
              {report.details.map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
    )
  }

  /** « Étape {i} sur {n} » with a segment for each step, at the right of the title: the ones reached are in the accent. The words are the label, the segments are only drawn. */
  const progress = (
    <span className="fl-progress">
      <span>{t('first-launch.etape-i-sur-n', { i: step, n: STEPS })}</span>
      <span className="fl-segments" aria-hidden="true">
        {Array.from({ length: STEPS }, (_, index) => (
          <span key={index} className={index < step ? 'done' : undefined} />
        ))}
      </span>
    </span>
  )
  const heading = step === 1 ? { title: t('first-launch.etape-1-titre'), intro: t('first-launch.etape-1-intro') } : step === 2 ? { title: t('first-launch.etape-2-titre'), intro: t('first-launch.etape-2-intro') } : { title: t('first-launch.etape-3-titre'), intro: t('first-launch.etape-3-intro') }

  return (
    <Sheet
      width={520}
      name="first-launch"
      busy={busy}
      icon="sparkle"
      title={t('first-launch.titre')}
      tools={progress}
      onCancel={close}
      footStart={
        <Button variant="text" disabled={busy} onClick={close}>
          {t('first-launch.plus-tard')}
        </Button>
      }
      actions={
        <>
          {step === STEPS && (
            <Button variant="text" disabled={busy} onClick={() => act.openOverlay(DISCOVER_REQUEST)}>
              {t('discover.lien-bienvenue')}
            </Button>
          )}
          {step > 1 && (
            <Button disabled={busy} onClick={() => setStep(step - 1)}>
              {t('import-sheet.retour')}
            </Button>
          )}
          {step < STEPS ? (
            <Button variant="primary" autoFocus dataAction={MAIN_ACTION} disabled={busy || (choices.source !== null && choices.categories.length === 0)} onClick={() => setStep(step + 1)}>
              {t('first-launch.suivant')}
            </Button>
          ) : (
            <Button variant="primary" autoFocus dataAction={MAIN_ACTION} busy={busy} disabled={snapshot === null} onClick={() => void finish()}>
              {busy ? working : request ? t('first-launch.importer-et-commencer') : t('first-launch.c-est-pret')}
            </Button>
          )}
        </>
      }
    >
      <div className="lu-sheet-form">
        {/* One region that stays: a screen reader says the title of the step that replaces the last one, while the focus stays on the main button. */}
        <div className="fl-head" aria-live="polite" aria-atomic="true">
          <h3 className="fl-step">{heading.title}</h3>
          <p>{heading.intro}</p>
        </div>

        {step === 1 && (
          <>
            {sources === null && <p className="lu-help">{t('first-launch.recherche')}</p>}
            {sources !== null && sources.length === 0 && <p className="lu-help">{t('first-launch.aucun-autre-navigateur-trouve-sur-ce-mac')}</p>}
            <ul className="fl-cards" role="radiogroup" aria-label={t('import-sheet.navigateur')}>
              {/* The list is the group of the radios: its items are not announced as a list inside it. */}
              {sources?.map((s) => (
                <li key={s.id} role="presentation">
                  <ChoiceCard name={s.name} note={s.id === 'safari' ? t('first-launch.safari-acces-disque') : undefined} chosen={s.id === choices.source} onChoose={() => choose(s)} />
                </li>
              ))}
              <li role="presentation">
                <ChoiceCard name={t('first-launch.commencer-vide')} chosen={choices.source === null} onChoose={() => choose(null)} />
              </li>
            </ul>
            {source && (
              <div className="fl-what">
                {/* Safari's card already says what matters (the disk access), before any choice. */}
                {source.blurb && source.id !== 'safari' && <p className="lu-help">{source.blurb}</p>}
                {source.profiles.length > 1 && (
                  // A div, not a label: a click on a row of the list would bubble to a label and press the button again, which reopens the list.
                  <div className="fl-field">
                    <span className="fl-label" id="first-launch-profile-label">
                      {t('import-sheet.profil')}
                    </span>
                    <Select labelledBy="first-launch-profile-label" value={choices.profile ?? source.profiles[0]?.id ?? ''} onChange={(profile) => change({ profile })} options={source.profiles.map((p) => ({ value: p.id, label: p.name }))} />
                  </div>
                )}
                {source.categories.map((category) => (
                  <label key={category} className="lu lu-check">
                    <input type="checkbox" checked={choices.categories.includes(category)} onChange={() => toggle(category)} />
                    <span>
                      {categoryLabel(source.id, category)}
                      {source.missing?.includes(category) && <em className="fl-missing">{t('import-sheet.fichier-a-choisir')}</em>}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <div className="fl-field">
              <span className="fl-label">{t('first-launch.etape-2-theme')}</span>
              <Segmented<Appearance>
                label={t('first-launch.etape-2-theme')}
                options={[
                  { value: 'auto', label: t('menu.automatique') },
                  { value: 'light', label: t('menu.clair') },
                  { value: 'dark', label: t('menu.sombre') }
                ]}
                value={appearance}
                onChange={(value) => change({ appearance: value })}
              />
            </div>

            <div className="fl-field" role="group" aria-labelledby="first-launch-color-label">
              <span className="fl-label" id="first-launch-color-label">
                {t('first-launch.couleur-de-l-espace', { name: space?.name ?? '' })}
              </span>
              <div className="first-launch-colors">
                {[null, ...FIRST_LAUNCH_COLORS.map((color) => color.id)].map((id) => (
                  <button
                    key={id ?? 'current'}
                    type="button"
                    className={`color-chip ${choices.color === id ? 'selected' : ''}`}
                    data-color={id ?? 'current'}
                    style={id === null && space ? { background: space.theme.baseColors[0] } : undefined}
                    onClick={() => change({ color: id })}
                    title={colorName(id)}
                    aria-label={colorName(id)}
                    aria-pressed={choices.color === id}
                  />
                ))}
                {/* The name of the colour chosen, in words beside the chips (never the colour alone). */}
                <p className="fl-color-name" aria-live="polite">
                  {colorName(choices.color)}
                </p>
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="fl-toggle">
              <span className="fl-toggle-text">
                <span>{t('first-launch.etape-3-blocker')}</span>
                <span className="lu-help">{t('first-launch.etape-3-blocker-aide')}</span>
              </span>
              <Switch label={t('first-launch.etape-3-blocker')} checked={blocker} onChange={(value) => change({ blocker: value })} />
            </div>
            <div className="fl-toggle">
              <span className="fl-toggle-text">
                <span>{t('settings.bloquer-les-bannieres-de-cookies')}</span>
                <span className="lu-help">{t('first-launch.etape-3-bannieres-aide')}</span>
              </span>
              <Switch label={t('settings.bloquer-les-bannieres-de-cookies')} checked={banners} onChange={(value) => change({ cookieBanners: value })} />
            </div>
            <div className="fl-toggle">
              <span className="fl-toggle-text">
                <span>{t('page-text.retrouver-une-page')}</span>
                <span className="lu-help">{t('page-text.retrouver-une-page-aide')}</span>
              </span>
              <Switch label={t('page-text.retrouver-une-page')} checked={pageText} onChange={(value) => change({ pageText: value })} />
            </div>
          </>
        )}

        {problem ? (
          <p className="fl-problem" role="alert">
            {problem}
          </p>
        ) : (
          <p className="lu-help">{t('first-launch.reprenez-quand-vous-voulez')}</p>
        )}
      </div>
    </Sheet>
  )
}
