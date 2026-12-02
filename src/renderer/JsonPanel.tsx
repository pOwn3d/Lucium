import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { CLIPBOARD_TEXT_MAX } from '@shared/clipboard-text'
import { formatBytes } from '@shared/downloads-view'
import { getKeyPlatform, t, tp } from '@shared/i18n'
import { formatAccelerator } from '@shared/keybindings'
import { JSON_INPUT_MAX, JSON_MAX_DEPTH, copyResult, errorExcerpt, formatJson, lineCount, minifyJson, type JsonIndent, type JsonResult } from '@shared/json-format'
import { api } from './api'
import { JsonGlyph, Sheet, useSpaceHue } from './templates'
import './json.css'

const INDENTS: readonly { value: JsonIndent; label: string }[] = [
  { value: 2, get label() { return t('json-panel.indent-2') } },
  { value: 4, get label() { return t('json-panel.indent-4') } },
  { value: 'tab', get label() { return t('json-panel.indent-tab') } }
]

/** What the panel last did with the text: the mode and the indentation it used, and the answer. */
interface Outcome {
  mode: 'format' | 'minify'
  indent: JsonIndent
  result: JsonResult
}

// The keys of the copy by hand (the accelerator notation of keybindings.ts, drawn for the system of the window).
const SELECT_ALL = 'CmdOrCtrl+A'
const COPY = 'CmdOrCtrl+C'

type CopyState = 'idle' | 'copied' | 'failed' | 'too-long'

const CHECK = <path d="m3.5 8.5 3 3 6-7" />
const ICONS: Record<'ok' | 'error' | 'warn' | 'neutral', ReactNode> = {
  ok: CHECK,
  error: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.8v3.8M8 11v.1" />
    </>
  ),
  warn: (
    <>
      <path d="M8 2.5 14 13H2z" />
      <path d="M8 6.5v3M8 11.3v.1" />
    </>
  ),
  neutral: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7.2v4M8 4.9v.1" />
    </>
  )
}
const icon = (children: ReactNode): ReactNode => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    {children}
  </svg>
)

const size = (text: string): string => tp('json-panel.taille', lineCount(text), { size: formatBytes(text.length) })

function syntaxMessage(result: Extract<JsonResult, { reason: 'syntax' }>): string {
  const where = { line: result.line, column: result.column }
  switch (result.kind) {
    case 'trailing-comma':
      return t('json-panel.erreur.virgule-finale', { ...where, close: result.close ?? ']' })
    case 'unexpected-end':
      return t('json-panel.erreur.fin-inattendue', where)
    case 'unterminated-string':
      return t('json-panel.erreur.chaine-non-fermee', where)
    default:
      return t('json-panel.erreur.caractere', { ...where, char: result.char ?? '' })
  }
}

interface Note {
  tone: 'ok' | 'error' | 'warn' | 'neutral'
  alert: boolean
  body: ReactNode
}

/**
 * The panel of File › Formateur JSON… (only while the function is on): paste a text, validate it, write it indented or on one line, copy it. Everything is
 * computed here from the text of the field (json-format.ts); the text never crosses a channel, is kept nowhere, and what is shown is written as text, never as HTML.
 * It sits in the template of the small editors (templates/Sheet.tsx), widened to hold two zones (json.css).
 */
export function JsonPanel() {
  const hue = useSpaceHue()
  const [input, setInput] = useState('')
  const [indent, setIndent] = useState<JsonIndent>(2)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [copy, setCopy] = useState<CopyState>('idle')
  const field = useRef<HTMLTextAreaElement>(null)
  const noteId = 'json-panel-note'
  // The keys of the hand copy are drawn for the system the window runs on (told to the texts with the snapshot).
  const platform = getKeyPlatform() ?? 'darwin'
  const close = () => api().closeOverlay()

  const result = outcome?.result
  const output = result?.ok ? result.text : ''
  const blank = input.trim() === ''
  const failed = result !== undefined && !result.ok && result.reason !== 'empty'

  const run = (mode: 'format' | 'minify', wanted: JsonIndent = indent): void => {
    setCopy('idle')
    setOutcome({ mode, indent: wanted, result: mode === 'format' ? formatJson(input, wanted) : minifyJson(input) })
  }

  // A mistake in the text puts the cursor on the faulty character, in the field, where the person fixes it.
  useEffect(() => {
    if (result === undefined || result.ok || result.reason !== 'syntax' || !field.current) return
    field.current.focus()
    field.current.setSelectionRange(result.offset, Math.min(result.offset + 1, field.current.value.length))
  }, [result])

  // « Copié » shows for two seconds.
  useEffect(() => {
    if (copy !== 'copied') return
    const timer = window.setTimeout(() => setCopy('idle'), 2000)
    return () => window.clearTimeout(timer)
  }, [copy])

  const doCopy = (): void => {
    void copyResult(output, (text) => api().writeClipboardText(text)).then((state) => state !== 'nothing' && setCopy(state))
  }

  const clear = (): void => {
    if (input === '' && outcome === null) return
    setInput('')
    setOutcome(null)
    setCopy('idle')
    field.current?.focus()
  }

  const changeIndent = (value: JsonIndent): void => {
    setIndent(value)
    // The result on screen follows the choice; a minified one has no indentation to change.
    if (outcome?.mode === 'format' && !blank) run('format', value)
  }
  const onIndentKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    event.stopPropagation()
    const at = INDENTS.findIndex((entry) => entry.value === indent)
    const next = INDENTS[(at + step + INDENTS.length) % INDENTS.length]!
    changeIndent(next.value)
    ;(event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[INDENTS.indexOf(next)])?.focus()
  }

  const note = useMemo((): Note | null => {
    if (copy === 'too-long') return { tone: 'warn', alert: true, body: t('json-panel.copie-trop-longue', { size: formatBytes(output.length), max: formatBytes(CLIPBOARD_TEXT_MAX), select: formatAccelerator(SELECT_ALL, platform), copy: formatAccelerator(COPY, platform) }) }
    if (copy === 'failed') return { tone: 'error', alert: true, body: t('json-panel.copie-echec') }
    if (result === undefined) return blank ? { tone: 'neutral', alert: false, body: t('json-panel.vide-statut') } : null
    if (result.ok) return { tone: 'ok', alert: false, body: outcome!.mode === 'minify' ? t('json-panel.valide-reduit') : t('json-panel.valide', { indent: INDENTS.find((entry) => entry.value === outcome!.indent)!.label }) }
    switch (result.reason) {
      case 'empty':
        return { tone: 'neutral', alert: false, body: t('json-panel.vide-statut') }
      case 'too-large':
        return { tone: 'error', alert: true, body: t('json-panel.trop-gros', { size: formatBytes(result.size), max: formatBytes(JSON_INPUT_MAX) }) }
      case 'too-deep':
        return { tone: 'error', alert: true, body: t('json-panel.erreur.trop-profond', { depth: JSON_MAX_DEPTH }) }
      case 'syntax': {
        const excerpt = errorExcerpt(input, result.offset)
        return {
          tone: 'error',
          alert: true,
          body: (
            <>
              {syntaxMessage(result)}
              <code className="jp-where">
                {excerpt.line.replace(/\t/g, ' ')}
                {'\n'}
                {' '.repeat(excerpt.mark)}
                <span className="jp-caret">^</span>
              </code>
            </>
          )
        }
      }
    }
  }, [copy, result, outcome, blank, output, input, platform])

  const onFieldKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      run('format')
    }
  }

  const copyDisabled = output === ''
  return (
    <Sheet
      className="json-panel"
      title={t('json-panel.titre')}
      context={t('json-panel.contexte')}
      glyph={<JsonGlyph />}
      hue={hue}
      onCancel={close}
      cancelLabel={t('json-panel.fermer')}
      primary={{ label: t('json-panel.formater') }}
      onSubmit={() => run('format')}
      footStart={
        <button type="button" className="tk-btn quiet" aria-disabled={input === '' && outcome === null} onClick={clear}>
          {t('json-panel.effacer')}
        </button>
      }
    >
      <div className="jp-bar">
        <div className="jp-indent" role="radiogroup" aria-label={t('json-panel.indentation')} onKeyDown={onIndentKey}>
          <span className="jp-indent-label" aria-hidden="true">
            {t('json-panel.indentation')}
          </span>
          {INDENTS.map((entry) => (
            <button key={String(entry.value)} type="button" role="radio" className="tk-chip" aria-checked={indent === entry.value} tabIndex={indent === entry.value ? 0 : -1} onClick={() => changeIndent(entry.value)}>
              {entry.label}
            </button>
          ))}
        </div>
        <span className="jp-spacer" />
        <button type="button" className="tk-btn" aria-disabled={blank} onClick={() => !blank && run('minify')}>
          {t('json-panel.reduire')}
        </button>
      </div>
      <div className="jp-panes">
        <section className="jp-pane" aria-labelledby="json-in-label">
          <div className="jp-pane-head">
            <label id="json-in-label" htmlFor="json-in">
              {t('json-panel.saisie')}
            </label>
            <span className="jp-meta">{input === '' ? '' : size(input)}</span>
          </div>
          <textarea
            ref={field}
            id="json-in"
            className="tk-field jp-text"
            data-autofocus
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            placeholder={t('json-panel.saisie-placeholder')}
            value={input}
            aria-invalid={failed ? true : undefined}
            aria-describedby={note ? noteId : undefined}
            onKeyDown={onFieldKey}
            onChange={(event) => {
              setInput(event.target.value)
              setOutcome(null)
              setCopy('idle')
            }}
          />
        </section>
        <section className="jp-pane" aria-labelledby="json-out-label">
          <div className="jp-pane-head">
            <span className="jp-name" id="json-out-label">
              {t('json-panel.resultat')}
            </span>
            <span className="jp-meta">{output === '' ? '' : size(output)}</span>
            <span className="jp-tools">
              {copy === 'copied' && (
                <span className="jp-copied" role="status">
                  {icon(CHECK)}
                  {t('json-panel.copie')}
                </span>
              )}
              <button type="button" className="tk-btn" aria-disabled={copyDisabled} onClick={doCopy}>
                {icon(
                  <>
                    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
                    <path d="M10.5 5.5v-1a1.5 1.5 0 0 0-1.5-1.5H4.5A1.5 1.5 0 0 0 3 4.5V9a1.5 1.5 0 0 0 1.5 1.5h1" />
                  </>
                )}
                {t('json-panel.copier')}
              </button>
            </span>
          </div>
          {output === '' ? (
            <div className="jp-empty" role="group" aria-label={t('json-panel.resultat')}>
              <JsonGlyph />
              <b>{blank && !failed ? t('json-panel.vide-titre') : t('json-panel.pas-de-resultat')}</b>
              <p>{blank && !failed ? t('json-panel.vide-aide') : t('json-panel.pas-de-resultat-aide')}</p>
            </div>
          ) : (
            <textarea className="tk-field jp-text" readOnly spellCheck={false} aria-labelledby="json-out-label" value={output} />
          )}
        </section>
      </div>
      {note && (
        <div className={`jp-note ${note.tone}`} id={noteId} role={note.alert ? 'alert' : 'status'}>
          {icon(ICONS[note.tone])}
          <div>{note.body}</div>
        </div>
      )}
    </Sheet>
  )
}
