// « Aperçu avant impression » (⌘P): a sheet over the page, the preview at the left and the settings at the right. The preview itself is a view of the
// main process (the PDF viewer of Chromium) laid over the box this sheet keeps for it: the sheet says where that box is, and takes the view away
// while it has a message to show there. The main process prints; the sheet only asks.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t, tp } from '@shared/i18n'
import { defaultPrintSettings, PRINT_COPIES_MAX, PRINT_PAPERS, PRINT_RANGE_MAX, PRINT_SCALES, printProblem, sheetCount, type PrintAction, type PrintPaper, type PrintScale, type PrintSettings, type PrintSheetRequest } from '@shared/print-preview'
import type { PdfMargins } from '@shared/pdf-source'
import { api } from './api'
import { Button, Field, Segmented, Switch } from './ui/controls'
import { Select } from './ui/Select'
import { Sheet } from './ui/surfaces'
import './print-sheet.css'

/** A pause after the last change before the page is laid out again: a range is typed one character at a time. */
export const PRINT_PREVIEW_DELAY_MS = 300

type Status = { state: 'loading' } | { state: 'ready'; pages: number } | { state: 'error' }

export function PrintSheet({ request }: { request: PrintSheetRequest }) {
  const act = api()
  const [settings, setSettings] = useState<PrintSettings>(() => defaultPrintSettings(request))
  const [status, setStatus] = useState<Status>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // The copies as typed: the field may be empty while the number is retyped; `settings.copies` keeps the last number read, within the bounds.
  const [copies, setCopies] = useState(() => String(settings.copies))
  const box = useRef<HTMLDivElement>(null)
  const asked = useRef(0)
  // The settings of the moment, for the effect that only runs when the pages drawn change.
  const latest = useRef(settings)
  latest.current = settings
  const change = <K extends keyof PrintSettings>(key: K, value: PrintSettings[K]): void => setSettings((current) => ({ ...current, [key]: value }))

  const problem = printProblem(settings, request.mac)
  const pdf = settings.destination === ''
  // What changes the pages drawn. The copies and the sides change what comes out of the printer, not the preview.
  const drawn = JSON.stringify([settings.pages === 'some' ? settings.range : '', settings.pages, settings.landscape, pdf || settings.color, settings.paper, settings.margins, settings.scale, settings.backgrounds, settings.headers])
  const readable = printProblem(settings, false) === null

  useEffect(() => {
    // A range that cannot be read yet leaves the last preview where it is.
    if (!readable) return
    const mine = ++asked.current
    setStatus({ state: 'loading' })
    const timer = setTimeout(() => {
      void act
        .printPreview(request.id, latest.current)
        .then((reply) => (reply.ok ? { state: 'ready' as const, pages: reply.pages } : { state: 'error' as const }))
        .catch((error: unknown) => {
          console.error('[print] the preview was not answered:', error)
          return { state: 'error' as const }
        })
        .then((next) => {
          if (mine === asked.current) setStatus(next)
        })
    }, PRINT_PREVIEW_DELAY_MS)
    return () => clearTimeout(timer)
  }, [drawn, readable, attempt, act, request.id])

  const ready = status.state === 'ready'
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const say = (): void => {
      const { x, y, width, height } = element.getBoundingClientRect()
      act.printPlace(request.id, ready ? { x, y, width, height } : null)
    }
    say()
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(say)
    resized?.observe(element)
    window.addEventListener('resize', say)
    return () => {
      resized?.disconnect()
      window.removeEventListener('resize', say)
    }
  }, [ready, act, request.id])

  const answer = (action: PrintAction): void => act.printAct(request.id, action, settings)
  const blocked = !ready || problem !== null || (!pdf && copies === '')
  const typeCopies = (text: string): void => {
    setCopies(text)
    if (text !== '') change('copies', Math.min(PRINT_COPIES_MAX, Math.max(1, Math.trunc(Number(text)) || 1)))
  }
  const sheets = status.state === 'ready' && status.pages > 0 ? sheetCount(status.pages, settings) : null

  return (
    <Sheet
      width={760}
      name="print"
      className="print-sheet"
      icon="print"
      title={t('print-sheet.titre')}
      count={sheets === null ? undefined : tp('print-sheet.feuilles', sheets)}
      footStart={
        <Button variant="text" dataAction="system" onClick={() => answer('system')}>
          {t('print-sheet.boite-systeme')}
        </Button>
      }
      actions={
        <>
          <Button dataAction="cancel" onClick={() => answer('cancel')}>
            {t('print-sheet.annuler')}
          </Button>
          <Button variant="primary" dataAction="print" disabled={blocked} onClick={() => answer('print')}>
            {pdf ? t('print-sheet.enregistrer') : t('print-sheet.imprimer')}
          </Button>
        </>
      }
      onCancel={() => answer('cancel')}
      onSubmit={() => !blocked && answer('print')}
    >
      <div className="print-body">
        <div className="print-preview" ref={box} role="group" aria-label={t('print-sheet.apercu')}>
          {status.state === 'loading' && (
            <p className="print-state" role="status">
              <span className="lu-spinner" aria-hidden="true" />
              {t('print-sheet.preparation')}
            </p>
          )}
          {status.state === 'error' && (
            <div className="print-state" role="alert">
              <strong>{t('print-sheet.erreur-titre')}</strong>
              <span>{t('print-sheet.erreur-detail')}</span>
              <Button dataAction="retry" onClick={() => setAttempt((n) => n + 1)}>
                {t('print-sheet.reessayer')}
              </Button>
            </div>
          )}
        </div>
        <div className="print-options">
          <div className="print-field">
            <span id="print-destination">{t('print-sheet.destination')}</span>
            <Select
              labelledBy="print-destination"
              value={settings.destination}
              onChange={(destination) => change('destination', destination)}
              options={[...request.printers.map((printer) => ({ value: printer.name, label: printer.label })), { value: '', label: t('print-sheet.pdf') }]}
            />
          </div>
          {request.printers.length === 0 && <p className="print-warning">{t('print-sheet.aucune-imprimante')}</p>}
          {!pdf && <Field type="number" min={1} max={PRINT_COPIES_MAX} label={t('print-sheet.copies')} value={copies} onChange={typeCopies} onBlur={() => copies !== '' && setCopies(String(settings.copies))} />}
          <div className="print-field">
            <span>{t('print-sheet.pages')}</span>
            <Segmented label={t('print-sheet.pages')} value={settings.pages} onChange={(pages) => change('pages', pages)} options={[{ value: 'all', label: t('print-sheet.toutes') }, { value: 'some', label: t('print-sheet.choisir') }]} />
            {settings.pages === 'some' && (
              <Field
                label={t('print-sheet.pages')}
                hideLabel
                placeholder={t('print-sheet.exemple')}
                maxLength={PRINT_RANGE_MAX}
                value={settings.range}
                onChange={(range) => change('range', range)}
                error={problem === null || settings.range === '' ? undefined : t(problem === 'range' ? 'print-sheet.plage-invalide' : 'print-sheet.une-seule-plage')}
              />
            )}
          </div>
          <div className="print-field">
            <span>{t('print-sheet.orientation')}</span>
            <Segmented label={t('print-sheet.orientation')} value={settings.landscape ? 'landscape' : 'portrait'} onChange={(value) => change('landscape', value === 'landscape')} options={[{ value: 'portrait', label: t('print-sheet.portrait') }, { value: 'landscape', label: t('print-sheet.paysage') }]} />
          </div>
          {!pdf && (
            <div className="print-field">
              <span>{t('print-sheet.couleur')}</span>
              <Segmented label={t('print-sheet.couleur')} value={settings.color ? 'color' : 'gray'} onChange={(value) => change('color', value === 'color')} options={[{ value: 'color', label: t('print-sheet.en-couleur') }, { value: 'gray', label: t('print-sheet.noir-et-blanc') }]} />
            </div>
          )}
          <details className="print-more">
            <summary>{t('print-sheet.plus')}</summary>
            <div className="print-field">
              <span id="print-paper">{t('print-sheet.format')}</span>
              <Select<PrintPaper> labelledBy="print-paper" value={settings.paper} onChange={(paper) => change('paper', paper)} options={PRINT_PAPERS.map((value) => ({ value, label: value }))} />
            </div>
            <div className="print-field">
              <span id="print-margins">{t('print-sheet.marges')}</span>
              <Select<PdfMargins>
                labelledBy="print-margins"
                value={settings.margins}
                onChange={(margins) => change('margins', margins)}
                options={[{ value: 'normal', label: t('print-sheet.marges-normales') }, { value: 'narrow', label: t('print-sheet.marges-etroites') }, { value: 'wide', label: t('print-sheet.marges-larges') }]}
              />
            </div>
            <div className="print-field">
              <span id="print-scale">{t('print-sheet.echelle')}</span>
              <Select<PrintScale> labelledBy="print-scale" value={settings.scale} onChange={(scale) => change('scale', scale)} options={PRINT_SCALES.map((value) => ({ value, label: t('print-sheet.pourcentage', { valeur: value }) }))} />
            </div>
            {!pdf && <Toggle label={t('print-sheet.recto-verso')} checked={settings.duplex} onChange={(on) => change('duplex', on)} />}
            <Toggle label={t('print-sheet.fonds')} checked={settings.backgrounds} onChange={(on) => change('backgrounds', on)} />
            <Toggle label={t('print-sheet.entetes')} checked={settings.headers} onChange={(on) => change('headers', on)} />
          </details>
        </div>
      </div>
    </Sheet>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="print-toggle">
      <span>{label}</span>
      <Switch label={label} checked={checked} onChange={onChange} />
    </div>
  )
}
