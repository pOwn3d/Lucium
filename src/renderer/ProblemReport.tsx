import { useEffect, useId, useState } from 'react'
import { PROBLEM_WORDS_MAX, reportSize, reportWithWords, type ProblemReportView } from '@shared/problem-report'
import { t, tp } from '@shared/i18n'
import { formatSize } from '@shared/translate-local'
import { api } from './api'
import { copyReport, leaveForSite, loadReport, saveReport, type ReportNotice } from './problem-report-actions'
import { Button } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './problem-report.css'

export interface ProblemReportSheetProps {
  report: ProblemReportView
  /** What the person wrote under « Ce qui s’est passé ». */
  words: string
  notice: ReportNotice | null
  onWords: (words: string) => void
  onCopy: () => void
  onSave: () => void
  onSite: () => void
  /** Asks for the report again, after a failure. */
  onRetry: () => void
  onClose: () => void
}

/**
 * The sheet as it is drawn from the report it is given (mock-up BR01): what happened, the report to read with its size, « Copier le rapport » and
 * « Enregistrer… » on the left of the foot, « Fermer » and the main action « Ouvrir la page Communauté » on the right. It opens on the field, where
 * Return writes a line: no button is the submit button of the form, so that Return never copies, saves or leaves for the site by accident.
 */
export function ProblemReportSheet({ report, words, notice, onWords, onCopy, onSave, onSite, onRetry, onClose }: ProblemReportSheetProps) {
  const ready = report.state === 'ready'
  const field = useId()
  const text = report.state === 'ready' ? reportWithWords(report.text, words) : ''
  const size = reportSize(text)
  return (
    <Sheet
      width={640}
      icon="bug"
      title={t('problem-report.signaler-un-probleme')}
      footStart={
        <>
          <Button disabled={!ready} onClick={onCopy}>
            {t('problem-report.copier')}
          </Button>
          <Button disabled={!ready} onClick={onSave}>
            {t('problem-report.enregistrer')}
          </Button>
        </>
      }
      actions={
        <>
          <Button onClick={onClose}>{t('templates.fermer')}</Button>
          <Button variant="primary" onClick={onSite}>
            {t('problem-report.ouvrir-la-page-communaute')}
          </Button>
        </>
      }
      onCancel={onClose}
    >
      <div className="problem-report">
        <p className="pr-intro">{t('problem-report.intro')}</p>
        <p className="pr-head">
          <label htmlFor={field}>{t('problem-report.ce-qui-s-est-passe')}</label> <span className="pr-aside">{t('problem-report.facultatif')}</span>
        </p>
        <textarea id={field} className="pr-words" rows={3} maxLength={PROBLEM_WORDS_MAX} value={words} placeholder={t('problem-report.exemple')} onChange={(e) => onWords(e.target.value)} />
        <p className="pr-head">
          <b>{t('problem-report.le-rapport')}</b>
          {ready && (
            <span className="pr-aside pr-size">
              {tp('problem-report.lignes', size.lines)} · {formatSize(size.bytes)}
            </span>
          )}
        </p>
        {report.state === 'ready' ? (
          <pre className="pr-text" tabIndex={0} aria-label={t('problem-report.apercu-du-rapport-a-relire')}>
            {text}
          </pre>
        ) : (
          <div className="pr-wait">
            <p role={report.state === 'failed' ? 'alert' : 'status'}>{report.state === 'failed' ? t('problem-report.le-rapport-n-a-pas-pu-etre-prepare') : t('problem-report.preparation-du-rapport')}</p>
            {report.state === 'failed' && (
              <Button dataAction="retry" onClick={onRetry}>
                {t('templates.reessayer')}
              </Button>
            )}
          </div>
        )}
        {notice && (
          <p className={`pr-status${notice.failed ? ' failed' : ''}`} role={notice.failed ? 'alert' : 'status'}>
            {notice.text}
          </p>
        )}
        <p className="pr-note">{t('problem-report.ce-que-contient-le-rapport')}</p>
      </div>
    </Sheet>
  )
}

/** What « Ouvrir la page Communauté » leaves on screen: the report is on the clipboard, and the page is open behind. */
export function ReportCopiedSheet({ notice, onAgain, onClose }: { notice: ReportNotice | null; onAgain: () => void; onClose: () => void }) {
  return (
    <Sheet
      width={420}
      icon="check"
      title={t('problem-report.rapport-copie')}
      footStart={
        <Button variant="text" onClick={onAgain}>
          {t('problem-report.copier-encore')}
        </Button>
      }
      actions={
        <Button variant="primary" autoFocus onClick={onClose}>
          {t('problem-report.termine')}
        </Button>
      }
      onCancel={onClose}
    >
      <div className="problem-report">
        <p className="pr-intro">{t('problem-report.collez')}</p>
        {notice && (
          <p className={`pr-status${notice.failed ? ' failed' : ''}`} role={notice.failed ? 'alert' : 'status'}>
            {notice.text}
          </p>
        )}
      </div>
    </Sheet>
  )
}

/**
 * « Signaler un problème… » (Aide): asks the main process for the report when it opens, and shows it. Nothing is sent: « Copier le rapport » puts the
 * text on the clipboard, « Enregistrer… » has the main process write it where the user chooses, and the main action copies it, then opens the page of
 * the site in a tab (the address is the main process's).
 */
export function ProblemReport() {
  const act = api()
  const [report, setReport] = useState<ProblemReportView>({ state: 'loading' })
  const [words, setWords] = useState('')
  const [notice, setNotice] = useState<ReportNotice | null>(null)
  const [copied, setCopied] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    void loadReport(act).then((view) => current && setReport(view))
    return () => {
      current = false
    }
  }, [act, attempt])

  const text = report.state === 'ready' ? reportWithWords(report.text, words) : null
  const copy = () => text !== null && void copyReport(act, text).then(setNotice)
  if (copied) return <ReportCopiedSheet notice={notice} onAgain={copy} onClose={() => act.closeOverlay()} />
  return (
    <ProblemReportSheet
      report={report}
      words={words}
      notice={notice}
      onWords={(next) => {
        setWords(next)
        // « Rapport copié » is about the text before this one.
        setNotice(null)
      }}
      onCopy={copy}
      onSave={() => void saveReport(act, words).then((saved) => saved && setNotice(saved))}
      onSite={() =>
        void leaveForSite(act, text).then((left) => {
          setNotice(left.notice)
          setCopied(left.copied)
        })
      }
      onRetry={() => {
        setReport({ state: 'loading' })
        setAttempt((count) => count + 1)
      }}
      onClose={() => act.closeOverlay()}
    />
  )
}
