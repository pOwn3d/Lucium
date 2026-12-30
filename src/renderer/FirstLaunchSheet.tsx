import { useEffect, useState, type ReactNode } from 'react'
import { canUndoImport, categoryLabel, defaultCategories, importSource, type ImportCategory, type ImportReport, type ImportSourceInfo } from '@shared/import-sources'
import { adsBlockingOn } from '@shared/privacy-dashboard'
import type { Settings } from '@shared/model'
import { api, useSnapshot } from './api'
import { archiveChoices } from './archive-choices'
import { FIRST_LAUNCH_COLORS, NO_CHOICES, firstLaunchActions, firstLaunchRequest, runFirstLaunchImport, type FirstLaunchChoices, type FirstLaunchColor } from './first-launch'
import { t } from '@shared/i18n'
import { Button, Segmented, Switch } from './ui/controls'
import { Select } from './ui/Select'
import { Sheet } from './ui/surfaces'
import { Icon } from './ui/Icon'
import { WindowLandmarks } from './WindowLandmarks'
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

/** The browser used last, by the date of its history; none when no date is known. */
const latest = (sources: readonly ImportSourceInfo[]): ImportSourceInfo | undefined =>
  sources.reduce<ImportSourceInfo | undefined>((best, source) => (source.lastUsed !== undefined && source.lastUsed > (best?.lastUsed ?? 0) ? source : best), undefined)

const taking = (source: ImportSourceInfo) => ({ source: source.id, profile: source.profiles[0]?.id, categories: defaultCategories(source) })

/**
 * The one welcome of a first launch: a form sheet of 520 px with three steps (boards « firstlaunch » and « welcome »).
 * Step 1: the browsers found on this Mac as cards, the one used last chosen, or start empty. « Importer et continuer » runs the import here.
 * Step 2: the appearance, and the colour of the space on screen; « Suivant » records them.
 * Step 3: what is set, one line each with its « Modifier »: the data taken, the look, the protection (its switches apply at once), the default browser.
 * « Passer » leaves a step without doing anything. No « Plus tard »: the close button and Escape close the sheet.
 * The browser of macOS comes last and is never chosen beforehand: its card says that it asks for the full disk access.
 */
/** The main button of a step, the one the focus goes back to: « Retour » leaves the page at step 1, and its focus with it. */
const MAIN_ACTION = 'first-launch-main'

/** « Signets, historique, onglets ouverts »: what a card would bring, as one line. */
const brings = (source: ImportSourceInfo): string =>
  source.categories
    .filter((category) => !source.missing?.includes(category))
    .map((category, index) => (index === 0 ? categoryLabel(source.id, category) : categoryLabel(source.id, category).toLocaleLowerCase()))
    .join(', ')

/** One line of the last step: what is set, and the button that changes it. */
function Line({ id, name, value, action, children }: { id: string; name: string; value: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <li className="fl-line" data-line={id}>
      <span className="fl-line-text">
        <span className="fl-line-name">{name}</span>
        <span className="lu-help">{value}</span>
      </span>
      {action}
      {children}
    </li>
  )
}

/** One choice of step 1: a radio the whole row answers for. The chosen row has the soft accent ground, its contour and a filled round mark: one mark, at the left. */
function ChoiceCard({ name, note, badge, chosen, onChoose }: { name: string; note?: string; badge?: string; chosen: boolean; onChoose: () => void }) {
  return (
    <label className={`fl-card${chosen ? ' chosen' : ''}`}>
      <input type="radio" name="first-launch-source" checked={chosen} onChange={onChoose} />
      <span className="fl-mark" aria-hidden="true" />
      <span className="fl-card-name">
        {name}
        {note && <span className="fl-card-note">{note}</span>}
      </span>
      {badge && <span className="fl-recent">{badge}</span>}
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
  /** The answer of the latest import, and the request it answers: shown at step 1 when something is left to do, summed up at step 3. */
  const [report, setReport] = useState<ImportReport | null>(null)
  const [imported, setImported] = useState('')
  /** The imports that still stand, the latest last, each with the browser it was taken from: what step 3 says. A card chosen afterwards, or a later attempt, changes nothing here. */
  const [taken, setTaken] = useState<{ message: string; name?: string }[]>([])
  const busy = working !== ''
  /** Why the last button did nothing, when the choices could not be recorded. */
  const [problem, setProblem] = useState('')
  /** Step 3: the protection switches are folded until « Modifier ». */
  const [protecting, setProtecting] = useState(false)
  /** Step 3: « La fenêtre en 4 repères » takes the place of the step, in the same sheet; « Retour » gives it back as it was. */
  const [landmarks, setLandmarks] = useState(false)
  const [isDefault, setIsDefault] = useState<boolean | null>(null)
  const [defaultNote, setDefaultNote] = useState('')
  // An import is running: set at once, before the next draw, so that a second press that comes with the first starts nothing. One object for
  // the life of the sheet, changed in place (never drawn).
  const [running] = useState({ current: false })

  useEffect(() => {
    let live = true
    act.importSources().then(
      (list) => {
        if (!live) return
        // The browsers found on this Mac; the sources that are only a file to choose stay in the import sheet of the menu.
        const found = list.filter((source) => source.id !== 'safari' && importSource(source.id)?.pickOnly !== true)
        setSources([...found, ...list.filter((source) => source.id === 'safari')])
        const recent = latest(found)
        if (recent) setChoices((current) => ({ ...current, ...taking(recent) }))
      },
      (error: unknown) => {
        console.warn('[first-launch] cannot list the browsers:', error)
        if (live) setSources([])
      }
    )
    const ask = (): void =>
      void act.defaultBrowser().then(
        (value) => {
          if (!live) return
          setIsDefault(value)
          // Chosen in the Settings of the system: what was said about going there no longer holds.
          if (value) setDefaultNote('')
        },
        // The answer stays what it was (unknown at first, and « Définir » is not drawn): the log says why.
        (error: unknown) => console.warn('[first-launch] whether Lucium is the default browser could not be read:', error)
      )
    ask()
    // Windows leaves the choice to its own Settings: ask again when the user comes back from there.
    window.addEventListener('focus', ask)
    return () => {
      live = false
      window.removeEventListener('focus', ask)
    }
  }, [act])

  // The first step is focused by the sheet itself (`autoFocus`); afterwards the focus goes back to the main button.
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
  const recent = latest(sources?.filter((s) => s.id !== 'safari') ?? [])
  const change = (patch: Partial<FirstLaunchChoices>) => setChoices((current) => ({ ...current, ...patch }))

  const choose = (next: ImportSourceInfo | null) => change(next ? taking(next) : { source: null, profile: undefined, categories: [] })
  const toggle = (category: ImportCategory) => change({ categories: choices.categories.includes(category) ? choices.categories.filter((c) => c !== category) : [...choices.categories, category] })

  // The close button and Escape. Not while an import runs: it goes on in the main process, and a sheet closed then never shows what was brought in,
  // nor its « Annuler l'import ».
  const close = () => {
    if (!busy) act.closeOverlay()
  }

  /** Records some choices; false, and the sheet says so, when they could not be. */
  const record = async (patch: Partial<FirstLaunchChoices>): Promise<boolean> => {
    setProblem('')
    try {
      if (snapshot) for (const action of firstLaunchActions({ ...NO_CHOICES, ...patch }, snapshot.state)) await act.dispatch(action)
      return true
    } catch (error) {
      console.warn('[first-launch] the choices could not be recorded:', error)
      setProblem(t('first-launch.choix-non-enregistres'))
      return false
    }
  }

  /** Runs one import request of the sheet and keeps its answer; a failure of the request is shown the same way, and logged. */
  const importing = async (work: () => Promise<ImportReport>): Promise<ImportReport | null> => {
    if (busy || running.current) return null
    running.current = true
    setWorking(t('first-launch.import-en-cours'))
    let answer: ImportReport
    try {
      answer = await work()
    } catch (error) {
      console.warn('[first-launch] the import failed:', error)
      answer = { ok: false, message: t('import-sheet.echec'), bookmarks: 0, folders: 0, history: 0, skipped: 0 }
    }
    setReport(answer)
    setWorking('')
    running.current = false
    return answer
  }

  const request = firstLaunchRequest(choices)
  /** What step 1 still has to import: nothing once this very request has been answered with success. */
  const toImport = request && !(report?.ok && imported === JSON.stringify(request)) ? request : null

  const take = async (pick = false) => {
    const wanted = pick ? request : toImport
    if (!wanted) return setStep(2)
    const answer = await importing(() => runFirstLaunchImport(act, pick ? { ...wanted, pick: true } : wanted))
    if (!answer?.ok) return
    setImported(JSON.stringify(wanted))
    setTaken((list) => [...list, { message: answer.message, name: sources?.find((s) => s.id === wanted.source)?.name }])
    // Something is left to do on this Mac (disk access, a file to choose): the step stays and shows it.
    if (!answer.needsDiskAccess && !answer.canPick) setStep(2)
  }

  const undo = async (token: string) => {
    const answer = await importing(() => act.importUndo(token))
    if (!answer) return
    setImported('')
    // Only the latest import can be taken back: the ones before it stand.
    if (answer.ok) setTaken((list) => list.slice(0, -1))
  }

  const keepLook = async () => {
    if (await record({ appearance: choices.appearance, color: choices.color })) setStep(3)
  }

  const skip = () => {
    // Nothing of a step passed over is recorded, nor said as set at the end.
    if (step === 2) change({ appearance: null, color: null })
    setStep(step + 1)
  }

  const latestTaken = taken.at(-1)

  const protect = (patch: Partial<FirstLaunchChoices>) => {
    change(patch)
    void record(patch)
  }

  /** The vault is an option, off by default: asking for this import turns it on, and its panel creates the vault, then reads the file. */
  const importPasswords = async () => {
    setProblem('')
    try {
      if (settings?.passwordManager !== true) await act.dispatch({ type: 'settings/update', patch: { passwordManager: true } })
      act.openOverlay({ panel: 'passwords' })
    } catch (error) {
      console.warn('[first-launch] the password vault could not be turned on:', error)
      setProblem(t('first-launch.choix-non-enregistres'))
    }
  }

  const makeDefault = () => {
    setDefaultNote('')
    act.setDefaultBrowser().then(
      async (outcome) => {
        if (outcome === 'failed') setDefaultNote(t('general-settings.navigateur-par-defaut-echec'))
        else if (outcome === 'failed-appimage') setDefaultNote(t('app.appimage-pas-navigateur-par-defaut'))
        else if (outcome === 'system-settings') setDefaultNote(t('general-settings.navigateur-par-defaut-parametres'))
        try {
          setIsDefault(await act.defaultBrowser())
        } catch (error) {
          console.warn('[first-launch] whether Lucium is the default browser could not be read:', error)
        }
      },
      (error: unknown) => {
        console.error('[first-launch] Lucium could not be made the default browser:', error)
        setDefaultNote(t('general-settings.navigateur-par-defaut-echec'))
      }
    )
  }

  /** What the import answered, with what is left to do about it. */
  const answered = report && (
    <div className="fl-answer">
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
      <div className="fl-answer-actions">
        {report.needsDiskAccess && <Button onClick={() => act.openDiskAccessSettings()}>{t('import-sheet.ouvrir-reglages-systeme')}</Button>}
        {(report.needsDiskAccess || report.canPick) && step === 1 && (
          <Button disabled={busy} onClick={() => void take(true)}>
            {t('import-sheet.choisir-le-fichier')}
          </Button>
        )}
        {canUndoImport(report) && (
          <Button disabled={busy} onClick={() => void undo(report.undoToken!)}>
            {t('import-sheet.annuler-l-import')}
          </Button>
        )}
      </div>
    </div>
  )

  const looks: Record<Appearance, string> = { auto: t('first-launch.comme-le-mac'), light: t('menu.clair'), dark: t('menu.sombre') }
  const shield = blocker ? (banners ? t('first-launch.protection-tout') : t('first-launch.protection-publicites')) : banners ? t('first-launch.protection-bannieres') : t('first-launch.protection-rien')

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

  if (landmarks) return <WindowLandmarks onBack={() => setLandmarks(false)} />

  return (
    <Sheet
      width={520}
      name="first-launch"
      busy={busy}
      icon="sparkle"
      title={t('first-launch.titre')}
      tools={
        <>
          {progress}
          <button type="button" className="fl-close" aria-label={t('first-launch.fermer')} title={t('first-launch.fermer')} aria-disabled={busy || undefined} onClick={close}>
            <Icon name="close" />
          </button>
        </>
      }
      onCancel={close}
      footStart={
        step < STEPS ? (
          <Button variant="text" disabled={busy} onClick={skip}>
            {t('first-launch.passer')}
          </Button>
        ) : (
          <Button variant="text" disabled={busy} onClick={() => setLandmarks(true)}>
            {t('first-launch.decouvrir-reperes')}
          </Button>
        )
      }
      actions={
        <>
          {step === 2 && <Button onClick={() => setStep(1)}>{t('import-sheet.retour')}</Button>}
          {step === 1 && (
            <Button variant="primary" autoFocus dataAction={MAIN_ACTION} busy={busy} disabled={choices.source !== null && choices.categories.length === 0} onClick={() => void take()}>
              {busy ? working : toImport ? t('first-launch.importer-et-continuer') : t('first-launch.continuer')}
            </Button>
          )}
          {step === 2 && (
            <Button variant="primary" autoFocus dataAction={MAIN_ACTION} disabled={snapshot === null} onClick={() => void keepLook()}>
              {t('first-launch.suivant')}
            </Button>
          )}
          {step === STEPS && (
            <Button variant="primary" autoFocus dataAction={MAIN_ACTION} busy={busy} onClick={close}>
              {t('first-launch.c-est-pret')}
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
                  <ChoiceCard name={s.name} note={s.id === 'safari' ? t('first-launch.safari-consequence') : brings(s)} badge={s.id === recent?.id ? t('first-launch.utilise-recemment') : undefined} chosen={s.id === choices.source} onChoose={() => choose(s)} />
                </li>
              ))}
              <li role="presentation">
                <ChoiceCard name={t('first-launch.commencer-vide')} note={t('first-launch.importer-plus-tard')} chosen={choices.source === null} onChoose={() => choose(null)} />
              </li>
            </ul>
            {source && (
              <div className="fl-what">
                {source.blurb && <p className="lu-help">{source.blurb}</p>}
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
            <p className="lu-help">{t('first-launch.mots-de-passe-non-repris')}</p>
            {answered}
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
          <ul className="fl-lines">
            <Line id="data" name={t('first-launch.donnees-reprises')} value={latestTaken ? [latestTaken.message, latestTaken.name].filter(Boolean).join(' · ') : t('first-launch.resume-sans-import')} action={<Button onClick={() => setStep(1)}>{t('first-launch.modifier')}</Button>}>
              {report && canUndoImport(report) && answered}
            </Line>
            <Line id="look" name={t('first-launch.apparence')} value={looks[appearance]} action={<Button onClick={() => setStep(2)}>{t('first-launch.modifier')}</Button>} />
            <Line id="protection" name={t('first-launch.protection')} value={shield} action={<Button onClick={() => setProtecting(!protecting)}>{t('first-launch.modifier')}</Button>}>
              {protecting && (
                <div className="fl-toggles">
                  {(
                    [
                      [t('first-launch.etape-3-blocker'), t('first-launch.etape-3-blocker-aide'), blocker, 'blocker'],
                      [t('settings.bloquer-les-bannieres-de-cookies'), t('first-launch.etape-3-bannieres-aide'), banners, 'cookieBanners'],
                      [t('page-text.retrouver-une-page'), t('page-text.retrouver-une-page-aide'), pageText, 'pageText']
                    ] as const
                  ).map(([label, help, checked, key]) => (
                    <div className="fl-toggle" key={key}>
                      <span className="fl-toggle-text">
                        <span>{label}</span>
                        <span className="lu-help">{help}</span>
                      </span>
                      <Switch label={label} checked={checked} onChange={(value) => protect({ [key]: value })} />
                    </div>
                  ))}
                </div>
              )}
            </Line>
            <Line
              id="archive"
              name={t('first-launch.onglets-inactifs')}
              value={t('first-launch.onglets-inactifs-archives')}
              action={
                <Select
                  label={t('settings-profiles.archiver-les-onglets-apres')}
                  value={String(settings?.autoArchiveHours ?? 12)}
                  options={archiveChoices().map(([hours, label]) => ({ value: String(hours), label }))}
                  onChange={(hours) => void act.dispatch({ type: 'settings/update', patch: { autoArchiveHours: Number(hours) } }).catch((error: unknown) => console.warn('[first-launch] the archive delay could not be set:', error))}
                />
              }
            />
            <Line
              id="default"
              name={t('settings.home-navigateur-par-defaut')}
              value={defaultNote || (isDefault ? t('settings.home-lucium-est-par-defaut') : t('first-launch.ouvrira-les-liens'))}
              action={isDefault === false && <Button variant="primary" onClick={makeDefault}>{t('first-launch.definir')}</Button>}
            />
            <Line id="passwords" name={t('first-launch.mots-de-passe')} value={t('first-launch.mots-de-passe-csv')} action={<Button onClick={() => void importPasswords()}>{t('first-launch.importer-csv')}</Button>} />
            <li className="fl-line" data-line="sync">
              <span className="lu-help">{t('first-launch.synchro-limites')}</span>
            </li>
          </ul>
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
