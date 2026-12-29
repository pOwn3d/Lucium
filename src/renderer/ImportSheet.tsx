import { useEffect, useRef, useState } from 'react'
import { canRunImport, canUndoImport, categoryLabel, counted, countText, defaultCategories, isImportPreview, suggestedSource, type ImportCategory, type ImportReport, type ImportSourceInfo } from '@shared/import-sources'
import { GUIDED_SETUP_REQUEST } from '@shared/settings-guide'
import { t, type PluralBase } from '@shared/i18n'
import { api } from './api'
import { holdOverlay } from './overlay-hold'
import { Button } from './ui/controls'
import { Icon } from './ui/Icon'
import { Select } from './ui/Select'
import { Sheet } from './ui/surfaces'
import './ui/rows.css'
import './import-sheet.css'

/**
 * "Import from Another Browser…": which browser (named as its application calls itself on this Mac), which profile, what to bring along. "Importer" reads and shows what would come in
 * (nothing is written yet); "Confirmer l’import" brings it in; "Annuler l’import" takes it back while it is the latest one. Once an import is in,
 * the sheet offers the complete configuration of the Settings (never opened by itself).
 */
/** One line of what an import brought, or left aside (planche C08). */
interface Outcome {
  key: string
  label: string
  text: string
  warn?: boolean
}

/** The lines of the account. At the preview, what would be left aside is a link that opens the reasons. */
function Outcomes({ report, pinned, preview, shown, onAside }: { report: ImportReport; pinned: boolean; preview?: boolean; shown?: boolean; onAside?: () => void }) {
  return (
    <ul className="import-outcomes lu-lined">
      {importOutcomes(report, pinned, preview).map((line) => (
        <li key={line.key} className={line.warn ? 'warn' : undefined}>
          <Icon name={line.warn ? 'warning' : 'check'} />
          <span className="import-text">
            <strong>{line.label}</strong>
            {line.warn && onAside ? (
              <button type="button" className="link-button" data-action="aside" aria-expanded={shown} onClick={onAside}>
                {line.text}
              </button>
            ) : (
              <span>{line.text}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** `pinned`: a sidebar of spaces was read (Arc, Zen), whose « bookmarks » are its pinned tabs (importers/service.ts). */
export function importOutcomes(report: ImportReport, pinned = false, preview = false): Outcome[] {
  const lines: Outcome[] = []
  // Before the import nothing is « imported » yet: the figure alone.
  const said = (key: PluralBase, count: number): string => (preview ? countText(count) : counted(key, count))
  if (report.bookmarks > 0) lines.push({ key: 'bookmarks', label: pinned ? t('import-sheet.onglets-epingles') : t('import-sheet.signets'), text: pinned ? said('import-sheet.onglets-epingles-importes', report.bookmarks) : said('import-sheet.signets-importes', report.bookmarks) })
  if (report.folders > 0) lines.push({ key: 'folders', label: t('import-sheet.dossiers'), text: said('import-sheet.dossiers-importes', report.folders) })
  if (report.history > 0) lines.push({ key: 'history', label: t('import-sheet.historique'), text: said('import-sheet.pages-d-historique', report.history) })
  if (report.spaces) lines.push({ key: 'spaces', label: t('import-sheet.espaces'), text: said('import-sheet.espaces-importes', report.spaces) })
  if (report.favorites) lines.push({ key: 'favorites', label: t('import-sheet.favoris'), text: said('import-sheet.favoris-importes', report.favorites) })
  if (report.splits) lines.push({ key: 'splits', label: t('import-sheet.vues-scindees'), text: said('import-sheet.vues-scindees-importees', report.splits) })
  const aside = report.skipped + (report.overLimit ?? 0)
  if (aside > 0) lines.push({ key: 'aside', label: t('import-sheet.laisses-de-cote'), text: counted('import-sheet.elements-laisses', aside), warn: true })
  return lines
}

/**
 * The four ways to keep a page, named once: a person who has just imported bookmarks looks for them under « Signets », and they are pinned tabs.
 */
function KeptWhere(): React.JSX.Element {
  const ways: [name: string, text: string][] = [
    [t('import-sheet.gardees-favoris'), t('import-sheet.gardees-favoris-texte')],
    [t('import-sheet.onglets-epingles'), t('import-sheet.gardees-epingles-texte')],
    [t('sidebar.bottom.reading-list'), t('import-sheet.gardees-lecture-texte')],
    [t('import-sheet.gardees-signets'), t('import-sheet.gardees-signets-texte')]
  ]
  return (
    <section className="import-kept" aria-labelledby="import-kept-title">
      <h3 id="import-kept-title">{t('import-sheet.gardees-titre')}</h3>
      <dl>
        {ways.map(([name, text]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function ImportSheet() {
  const act = api()
  const [sources, setSources] = useState<ImportSourceInfo[] | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [profile, setProfile] = useState<string | undefined>(undefined)
  const [ticked, setTicked] = useState<ImportCategory[]>([])
  /** What the sheet is waiting for ('' when idle): the label of the main button while it does. */
  const [working, setWorking] = useState('')
  const busy = working !== ''
  const [report, setReport] = useState<ImportReport | null>(null)
  /** How long the writing took, in seconds, and the browser it came from: said by the report of an import. */
  const [done, setDone] = useState<{ seconds: number; from: string; pinned: boolean } | null>(null)
  const [detailed, setDetailed] = useState(false)
  // An import is being written, or taken back: the sheet cannot be left until it is over. Leaving would stop nothing (the import goes to its end)
  // and would take away the report, with the only button that takes the import back.
  const [writing, setWriting] = useState(false)
  /** The browser chosen on opening, said to be found on this Mac. */
  const [suggested, setSuggested] = useState<string | null>(null)
  // A report that lands out of view (a short window) is brought into it: it says why nothing happened.
  const shownReport = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (report) shownReport.current?.scrollIntoView?.({ block: 'nearest' })
  }, [report])
  useEffect(() => (writing ? holdOverlay() : undefined), [writing])

  useEffect(() => {
    let live = true
    act.importSources().then(
      (list) => {
        if (!live) return
        setSources(list)
        // The browser used last is chosen already, and said to be found here: one click less. A choice already made is kept.
        const found = suggestedSource(list)
        if (!found) return
        setSuggested(found.id)
        setChosen((current) => {
          if (current !== null) return current
          setProfile(found.profiles[0]?.id)
          setTicked(defaultCategories(found))
          return found.id
        })
      },
      (error: unknown) => {
        console.warn('[import] cannot list the browsers:', error)
        if (live) setSources([])
      }
    )
    return () => {
      live = false
    }
  }, [act])

  const source = sources?.find((s) => s.id === chosen)
  const choose = (next: ImportSourceInfo) => {
    setChosen(next.id)
    setProfile(next.profiles[0]?.id)
    setTicked(defaultCategories(next))
    setReport(null)
  }
  // While a request is under way (`busy`) the choices cannot be changed: the preview that comes back was read for the choices as they were when it was asked,
  // and it would be shown beside other ones.
  /** A preview shows what was ticked when it was made: changing a choice withdraws it, so that "Confirmer" never confirms something other than what is on screen. */
  const withdraw = () => setReport((current) => (current?.token !== undefined ? null : current))
  const toggle = (category: ImportCategory) => {
    withdraw()
    setTicked((current) => (current.includes(category) ? current.filter((c) => c !== category) : [...current, category]))
  }
  const changeProfile = (id: string) => {
    withdraw()
    setProfile(id)
  }

  /** Runs a request of the sheet and shows its report in place of the previous one; a failure of the request is shown the same way, and logged. */
  const ask = async (label: string, work: () => Promise<ImportReport>) => {
    setWorking(label)
    setReport(null)
    setDone(null)
    setDetailed(false)
    try {
      setReport(await work())
    } catch (error) {
      console.warn('[import] the request failed:', error)
      setReport({ ok: false, message: t('import-sheet.echec'), bookmarks: 0, folders: 0, history: 0, skipped: 0 })
    } finally {
      setWorking('')
    }
  }

  const run = async (pick = false) => {
    if (!source || !canRunImport(source, ticked, busy)) return
    await ask(t('import-sheet.lecture'), () => act.importPreview({ source: source.id, categories: ticked, ...(profile ? { profile } : {}), ...(pick ? { pick: true } : {}) }))
  }
  /** A request that writes: the sheet stays until its report is on screen. */
  const write = async (label: string, work: () => Promise<ImportReport>) => {
    if (busy) return
    setWriting(true)
    try {
      await ask(label, work)
    } finally {
      setWriting(false)
    }
  }
  const confirm = (token: string) => {
    const from = source?.name ?? ''
    const pinned = source?.id === 'arc' || ticked.includes('sidebar')
    const started = Date.now()
    return write(t('import-sheet.import'), async () => {
      const written = await act.importCommit(token)
      if (written.ok) setDone({ seconds: Math.max(1, Math.round((Date.now() - started) / 1000)), from, pinned })
      return written
    })
  }
  const undo = (token: string) => write(t('import-sheet.annulation'), () => act.importUndo(token))
  const leave = () => {
    if (!writing) act.closeOverlay()
  }

  /** From the report back to the choices: another browser can be imported without closing the sheet. */
  const again = () => {
    setDone(null)
    setReport(null)
    setDetailed(false)
    setChosen(null)
    setTicked([])
  }

  /** The preview waits for the user's answer: nothing has been written. */
  const confirming = isImportPreview(report)

  // « Ouvrir l’espace importé » (planche C08): the space the import wrote into.
  const importedSpace = done ? report?.spaceId : undefined

  const actions = (
    <>
      {report?.needsDiskAccess && <Button onClick={() => act.openDiskAccessSettings()}>{t('import-sheet.ouvrir-reglages-systeme')}</Button>}
      {(report?.needsDiskAccess || report?.canPick || (!report && source?.missing?.some((category) => ticked.includes(category)))) && (
        <Button disabled={busy} onClick={() => void run(true)}>
          {t('import-sheet.choisir-le-fichier')}
        </Button>
      )}
      {confirming && (
        <Button disabled={busy} onClick={() => setReport(null)}>
          {t('import-sheet.retour')}
        </Button>
      )}
      {canUndoImport(report) && (
        <Button
          disabled={busy}
          onClick={() => {
            act.closeOverlay()
            act.openOverlay(GUIDED_SETUP_REQUEST)
          }}
        >
          {t('import-sheet.configuration-rapide')}
        </Button>
      )}
      {importedSpace && (
        <Button
          dataAction="open-space"
          disabled={busy}
          onClick={() => {
            void act.dispatch({ type: 'space/select', id: importedSpace })
            act.closeOverlay()
          }}
        >
          {t('import-sheet.ouvrir-l-espace-importe')}
        </Button>
      )}
      <Button variant={report?.ok && !confirming ? 'primary' : 'secondary'} disabled={writing} onClick={leave}>
        {report?.ok && !confirming ? t('settings.termine') : t('import-sheet.annuler')}
      </Button>
      {confirming ? (
        <Button variant="primary" disabled={busy} onClick={() => void confirm(report!.token!)}>
          {busy ? working : t('import-sheet.confirmer-l-import')}
        </Button>
      ) : (
        !report?.ok && (
          <Button variant="primary" disabled={!canRunImport(source, ticked, busy)} onClick={() => void run()}>
            {busy ? working : t('import-sheet.importer')}
          </Button>
        )
      )}
    </>
  )

  const hasDetails = !!report?.details && report.details.length > 0
  // Something counted to show as lines: a preview, or the report of an import.
  const figures = !!report && report.ok && (confirming || done !== null) && importOutcomes(report).length > 0
  const aside = !!report && report.skipped + (report.overLimit ?? 0) > 0

  return (
    <Sheet
      width={640}
      name="import"
      busy={writing}
      icon="upload"
      title={t('import-sheet.importer-depuis-votre-ancien-navigateur')}
      // Taking an import back is a discreet link, apart from « Terminé »: it is the same command.
      footStart={
        canUndoImport(report) || (done && hasDetails) ? (
          <>
            {canUndoImport(report) && (
              <Button variant="text" dataAction="undo" disabled={busy} onClick={() => void undo(report!.undoToken!)}>
                {t('import-sheet.annuler-l-import')}
              </Button>
            )}
            {done && hasDetails && (
              <Button variant="text" dataAction="details" onClick={() => setDetailed(!detailed)}>
                {detailed ? t('import-sheet.masquer-le-rapport') : t('import-sheet.voir-le-rapport')}
              </Button>
            )}
          </>
        ) : undefined
      }
      actions={actions}
      onCancel={leave}
    >
      <div className="import">
      {done ? (
        <>
          <p className="import-done">
            <span className="lu-pill succes">
              <Icon name="check" />
              {t('settings.termine')}
            </span>
            {t('import-sheet.depuis-en-secondes', { name: done.from, seconds: done.seconds })}
          </p>
          {report && <Outcomes report={report} pinned={done.pinned} />}
          {(report?.bookmarks ?? 0) > 0 && <KeptWhere />}
          <p className="import-again">
            <Button variant="text" dataAction="again" disabled={busy} onClick={again}>
              {t('import-sheet.autre-import')}
            </Button>
          </p>
        </>
      ) : (
        <>
      <p className="import-intro">{t('import-sheet.intro')}</p>

      {sources === null && <p className="muted">{t('import-sheet.recherche-des-navigateurs')}</p>}
      <ul className={`import-sources ${(sources?.length ?? 0) > 1 ? 'several' : ''}`} role="radiogroup" aria-label={t('import-sheet.navigateur')}>
        {sources?.map((s) => (
          <li key={s.id}>
            <label className={`import-row ${s.id === chosen ? 'chosen' : ''}`}>
              <input type="radio" name="import-source" checked={s.id === chosen} disabled={busy} onChange={() => choose(s)} />
              <span className="import-text">
                <strong>
                  {s.name}
                  {s.id === suggested && <span className="import-found">{t('import-sheet.trouve-sur-ce-mac')}</span>}
                </strong>
                <span>{s.blurb}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      {source && (
        <div className="import-options">
          {source.profiles.length > 1 && (
            // A div, not a label: a click on a row of the list would bubble to a label and press the button again, which reopens the list.
            <div className="import-profile">
              <span id="import-profile-label">{t('import-sheet.profil')}</span>
              <Select labelledBy="import-profile-label" value={profile ?? source.profiles[0]?.id ?? ''} disabled={busy} onChange={changeProfile} options={source.profiles.map((p) => ({ value: p.id, label: p.name }))} />
            </div>
          )}
          {source.categories.map((category) => (
            <label key={category} className="import-category">
              <input type="checkbox" checked={ticked.includes(category)} disabled={busy} onChange={() => toggle(category)} />
              <span>
                {categoryLabel(source.id, category)}
                {source.missing?.includes(category) && <em className="import-missing">{t('import-sheet.fichier-a-choisir')}</em>}
              </span>
            </label>
          ))}
        </div>
      )}

        </>
      )}

      {report && (
        <>
          {/* With figures on screen the sentence is only said (to a screen reader): the lines are the one account. */}
          <p ref={shownReport} className={`import-report ${report.ok ? 'ok' : 'failed'}${figures ? ' lu-sr' : ''}`} role={report.ok ? 'status' : 'alert'}>
            {report.message}
          </p>
          {confirming && figures && (
            <>
              <p className="import-ready">{t('import-sheet.pret-a-importer', { name: source?.name ?? '' })}</p>
              <Outcomes report={report} pinned={source?.id === 'arc' || ticked.includes('sidebar')} preview onAside={() => setDetailed(!detailed)} shown={detailed} />
            </>
          )}
          {figures && report.notes?.map((note) => (
            <p key={note} className="import-note">
              {note}
            </p>
          ))}
          {confirming && <p className="muted import-pending">{t('import-sheet.rien-n-est-encore-importe-confirmez-pour-l')}</p>}
          {report.details && report.details.length > 0 && (
            <ul className="import-details" hidden={(done !== null || (confirming && aside)) && !detailed} aria-label={t('import-sheet.detail-de-l-import')}>
              {report.details.map((line, index) => (
                // Two lines can read the same (two files that failed alike): the position keeps them apart.
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ul>
          )}
          {canUndoImport(report) && <p className="muted import-pending">{t('import-sheet.configuration-rapide-aide')}</p>}
        </>
      )}

      </div>
    </Sheet>
  )
}
