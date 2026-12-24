// « Traduire du texte… »: two columns, the text typed, pasted or dropped on the left, its translation on this computer on the right, 400 ms after the
// last key stroke. Nothing is kept: the window forgets both when it closes.

import { useCallback, useEffect, useRef, useState } from 'react'
import { t, tp } from '@shared/i18n'
import { OTHER_LANGUAGES, languageName } from '@shared/translate-quick'
import { answers, AUTO, TEXT_DEBOUNCE_MS, TEXT_MAX_CHARS, type TextAsked, type TextTranslation, type TextWindowContext } from '@shared/translate-text'
import { api } from './api'
import { TranslateInstall } from './TranslateInstall'
import './templates/primitives.css'
import './translate.css'

export function TranslateTextWindow() {
  const [source, setSource] = useState('')
  const [from, setFrom] = useState<string>(AUTO)
  const [to, setTo] = useState('')
  const [canReplace, setCanReplace] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [result, setResult] = useState<TextTranslation | null>(null)
  const [working, setWorking] = useState(false)
  const [truncated, setTruncated] = useState(false)
  // What `result` answers: the text may have changed since.
  const [answered, setAnswered] = useState<TextAsked | null>(null)
  const [note, setNote] = useState('')
  const [again, setAgain] = useState(0)
  // The answer of an older text never replaces that of a newer one.
  const asked = useRef(0)

  useEffect(() => {
    void api()
      .translateText({ action: 'context' })
      .then((reply) => {
        const context = reply as TextWindowContext | null
        if (!context || !('source' in context)) return
        setSource(context.source)
        setTruncated(context.truncated === true)
        setTo(context.target)
        setCanReplace(context.canReplace)
        setPinned(context.pinned)
      })
      .catch((error: unknown) => console.warn('[translate] the window could not read what it was opened with:', error))
  }, [])

  useEffect(() => {
    const request = ++asked.current
    setNote('')
    if (source.trim() === '' || to === '') {
      setResult(null)
      setWorking(false)
      return
    }
    const timer = setTimeout(() => {
      setWorking(true)
      void api()
        .translateText({ action: 'text', text: source, from, to })
        .then(
          (reply) => reply as TextTranslation | null,
          (error: unknown) => {
            console.warn('[translate] the text could not be translated:', error)
            return null
          }
        )
        .then((reply) => {
          if (request !== asked.current) return
          setResult(reply ?? { ok: false, message: t('translate.unavailable') })
          setAnswered({ text: source, from, to })
          setWorking(false)
        })
    }, TEXT_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [source, from, to, again])

  const copy = useCallback((text: string) => {
    void api()
      .writeClipboardText(text)
      .then((ok) => setNote(ok ? t('json-panel.copie') : t('translate.unavailable')))
      .catch((error: unknown) => {
        console.warn('[translate] the translation could not be copied:', error)
        setNote(t('translate.unavailable'))
      })
  }, [])
  const replace = (text: string): void => {
    void api()
      .translateText({ action: 'replace', text })
      .then((reply) => {
        const answer = reply as { ok: boolean; message?: string } | null
        if (!answer?.ok) setNote(answer?.message ?? t('translate.unavailable'))
      })
      .catch((error: unknown) => {
        console.warn('[translate] the selection of the page could not be replaced:', error)
        setNote(t('translate.unavailable'))
      })
  }

  const detected = from === AUTO && result?.ok ? t('translate.text-detected', { language: languageName(result.from) }) : t('translate.text-detect')
  const translated = result?.ok ? result.text : ''
  // Through English both halves may be missing: the installation is asked for the whole pair.
  const pairs = result && !result.ok ? result.missing : undefined
  const missing = pairs?.length ? ([pairs[0]![0], pairs.at(-1)![1]] as const) : undefined
  return (
    <main className="tt-window">
      <div className="tt-columns">
        <section className="tt-column">
          <select className="tk-field" aria-label={t('translate.text-from')} value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value={AUTO}>{detected}</option>
            {OTHER_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {languageName(code)}
              </option>
            ))}
          </select>
          <textarea className="tk-field tt-text" aria-label={t('translate.text-source')} placeholder={t('translate.text-hint')} maxLength={TEXT_MAX_CHARS} value={source} onChange={(e) => {
            setSource(e.target.value)
            setTruncated(false)
          }} autoFocus />
          <p className="tt-count">{truncated ? t('translate.text-truncated', { max: TEXT_MAX_CHARS }) : tp('translate.text-count', source.length)}</p>
        </section>
        <section className="tt-column">
          <select className="tk-field" aria-label={t('translate.text-to')} value={to} onChange={(e) => setTo(e.target.value)}>
            {(OTHER_LANGUAGES.includes(to) || to === '' ? OTHER_LANGUAGES : [to, ...OTHER_LANGUAGES]).map((code) => (
              <option key={code} value={code}>
                {languageName(code)}
              </option>
            ))}
          </select>
          {missing ? (
            <TranslateInstall from={missing[0]} to={missing[1]} onInstalled={() => setAgain((n) => n + 1)} />
          ) : (
            <textarea className="tk-field tt-text" aria-label={t('translate.text-result')} readOnly value={translated} />
          )}
          <p className="tt-problem" role="status">
            {working ? t('translate.text-working') : result && !result.ok && !missing ? result.message : note}
          </p>
          <div className="tt-actions">
            <button type="button" className="tk-btn" disabled={!translated} onClick={() => copy(translated)}>
              {t('cmd.copier')}
            </button>
            {canReplace && (
              <button type="button" className="tk-btn primary" disabled={!translated || working || !answers(answered, { text: source, from, to })} onClick={() => replace(translated)}>
                {t('translate.text-replace')}
              </button>
            )}
          </div>
        </section>
      </div>
      <footer className="tt-foot">
        <span>{t('translate.text-footer')}</span>
        <label>
          <input
            type="checkbox"
            checked={pinned}
            onChange={(e) => {
              setPinned(e.target.checked)
              void api().translateText({ action: 'pin', on: e.target.checked })
            }}
          />{' '}
          {t('translate.text-pin')}
        </label>
      </footer>
    </main>
  )
}
