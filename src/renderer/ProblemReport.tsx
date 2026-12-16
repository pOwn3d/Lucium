import { useEffect, useState } from 'react'
import type { ProblemReportView } from '@shared/problem-report'
import { t } from '@shared/i18n'
import { api } from './api'
import { copyReport, loadReport, saveReport, type ReportNotice } from './problem-report-actions'
import { Button } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './problem-report.css'

export interface ProblemReportSheetProps {
  report: ProblemReportView
  notice: ReportNotice | null
  onCopy: () => void
  onSave: () => void
  onSite: () => void
  onClose: () => void
}

/**
 * The sheet as it is drawn from the report it is given (design handoff § 9): 560 px, the text to read, « Copier » and « Enregistrer… » on the left of the foot,
 * « Fermer » and the main action « Ouvrir la page Communauté » on the right. No button is the submit button of the form, so that Return never copies,
 * saves or leaves for the site by accident; Escape and « Fermer » leave it.
 */
export function ProblemReportSheet({ report, notice, onCopy, onSave, onSite, onClose }: ProblemReportSheetProps) {
  const ready = report.state === 'ready'
  return (
    <Sheet
      width={880}
      icon="bug"
      title={t('problem-report.signaler-un-probleme')}
      footStart={
        <>
          <Button variant="text" disabled={!ready} onClick={onCopy}>
            {t('problem-report.copier')}
          </Button>
          <Button variant="text" disabled={!ready} onClick={onSave}>
            {t('problem-report.enregistrer')}
          </Button>
        </>
      }
      actions={
        <>
          {/* The focus starts on « Fermer », as it did when it was the main button: Return right after the sheet opens must not leave for the site. */}
          <Button autoFocus onClick={onClose}>
            {t('templates.fermer')}
          </Button>
          <Button variant="primary" onClick={onSite}>
            {t('problem-report.ouvrir-la-page-communaute')}
          </Button>
        </>
      }
      onCancel={onClose}
    >
      <div className="problem-report">
        <p className="pr-intro">{t('problem-report.intro')}</p>
        {report.state === 'ready' ? (
          <pre className="pr-text" tabIndex={0} aria-label={t('problem-report.apercu-du-rapport-a-relire')}>
            {report.text}
          </pre>
        ) : (
          <p className="pr-wait" role={report.state === 'failed' ? 'alert' : 'status'}>
            {report.state === 'failed' ? t('problem-report.le-rapport-n-a-pas-pu-etre-prepare') : t('problem-report.preparation-du-rapport')}
          </p>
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

/**
 * « Signaler un problème… » (Aide): asks the main process for the report when it opens, and shows it. Nothing is sent: « Copier » puts the text on the clipboard,
 * « Enregistrer… » has the main process write it where the user chooses, and the main action opens the page of the site in a tab (the address is the main process's).
 */
export function ProblemReport() {
  const act = api()
  const [report, setReport] = useState<ProblemReportView>({ state: 'loading' })
  const [notice, setNotice] = useState<ReportNotice | null>(null)

  useEffect(() => {
    let current = true
    void loadReport(act).then((view) => current && setReport(view))
    return () => {
      current = false
    }
  }, [act])

  return (
    <ProblemReportSheet
      report={report}
      notice={notice}
      onCopy={() => report.state === 'ready' && void copyReport(act, report.text).then(setNotice)}
      onSave={() => void saveReport(act).then((saved) => saved && setNotice(saved))}
      onSite={() => {
        // The sheet goes, then the page opens in a tab: the clipboard keeps the report for the message.
        act.closeOverlay()
        act.openProblemSite()
      }}
      onClose={() => act.closeOverlay()}
    />
  )
}
