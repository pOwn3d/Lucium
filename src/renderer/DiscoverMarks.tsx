import { useEffect, useRef, useState } from 'react'
import type { DiscoverMark } from '@shared/discover-marks'
import { t, type MessageKey } from '@shared/i18n'

/** The mark of a card, written in words; nothing for a card without one (the box beside it says that). */
export function MarkBadge({ mark }: { mark: DiscoverMark | undefined }) {
  if (mark === undefined) return null
  return (
    <span className="dv-badge dv-mark">
      <span aria-hidden="true">✓ </span>
      {t(mark === 'known' ? 'discover.repere-connue' : 'discover.repere-essayee')}
    </span>
  )
}

/** « Je connais »: a real box, named with the function it speaks of. */
export function KnownBox({ name, mark, onChange }: { name: string; mark: DiscoverMark | undefined; onChange: (on: boolean) => void }) {
  return (
    <label className="dv-known">
      <input type="checkbox" checked={mark === 'known'} aria-label={t('discover.repere-connais-nom', { name })} onChange={(e) => onChange(e.target.checked)} />
      {t('discover.repere-connais')}
    </label>
  )
}

/** The one switch of the marks and of the notebook, in the panel itself: off by default. */
export function MarksSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const [note, setNote] = useState('')
  return (
    <div className="dv-marks-switch">
      <label className="dv-tipbox">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            onChange(e.target.checked)
            setNote(t(e.target.checked ? 'discover.reperes-actives' : 'discover.reperes-coupes'))
          }}
        />
        {t('discover.reperes-case')}
      </label>
      <p className="dv-guide-text">{t('discover.reperes-aide')}</p>
      <p className="dv-guide-note" role="status" aria-live="polite">
        {note}
      </p>
    </div>
  )
}

/** « Oublier mes repères » / « Vider mon carnet »: asks first, on « Annuler », then says what was done. */
export function ForgetMarks({ textKey, onForget }: { textKey: MessageKey; onForget: () => void }) {
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const cancel = useRef<HTMLButtonElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const answered = useRef(false)
  // The focus follows the question: to « Annuler » when it is asked, back to the button once it is answered.
  useEffect(() => {
    if (asking) cancel.current?.focus()
    else if (answered.current) button.current?.focus()
    answered.current = asking
  }, [asking])

  return (
    <div className="dv-forget">
      {asking ? (
        <>
          <span role="alert">{t('discover.oublier-question')}</span>
          <button
            type="button"
            className="tk-btn primary"
            onClick={() => {
              onForget()
              setNote(t('discover.oublie'))
              setAsking(false)
            }}
          >
            {t('discover.oublier-oui')}
          </button>
          <button ref={cancel} type="button" className="tk-btn" onClick={() => setAsking(false)}>
            {t('discover.oublier-non')}
          </button>
        </>
      ) : (
        <button
          ref={button}
          type="button"
          className="tk-btn"
          onClick={() => {
            setNote('')
            setAsking(true)
          }}
        >
          {t(textKey)}
        </button>
      )}
      <p className="dv-guide-note" role="status" aria-live="polite">
        {note}
      </p>
    </div>
  )
}
