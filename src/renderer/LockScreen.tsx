// The lock screen: what replaces the whole window while Lucium is locked (`kind: 'app'`), or the page card while the space on screen is locked
// (`kind: 'space'`). The interface is given a skeleton state meanwhile (shared/lock.ts, redactForLock): there is nothing behind this to uncover.
// A phrase typed here goes to the main process, which checks it against the hash it keeps; Touch ID, where the Mac has it, is asked for first.

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { Space } from '@shared/model'
import type { LockTarget } from '@shared/lock'
import { PASSPHRASE_MAX_LENGTH, type UiSnapshot } from '@shared/ipc'
import { spaceGlyph } from '@shared/space-icon'
import { resolveAppearance, themeVars } from '@shared/theme'
import { api } from './api'
import { useCountdown } from './use-countdown'
import { Icon } from './ui/Icon'
import './ui/ui.css'
import './lock.css'
import { t } from '@shared/i18n'

/** Where lock.json is, for a person who cannot reach the menu of Lucium (the menu is cut down while it is locked). */
const lockFilePath = (platform: string): string =>
  platform === 'win32' ? '%APPDATA%\\Lucium\\lock.json' : platform === 'linux' ? '~/.config/Lucium/lock.json' : '~/Library/Application Support/Lucium/lock.json'

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The "try again in N s." the main process ends a refusal with (lock-service.ts), in the language of the interface: the live countdown below
 * takes its place.
 */
function waitPattern(): RegExp {
  const [before = '', after = ''] = t('lock-service.reessayez-dans-seconds-s', { seconds: '\u0000' }).split('\u0000')
  return new RegExp(` ?${escapeRegExp(before)}\\d+${escapeRegExp(after)}`)
}

export function LockScreen({ snapshot, kind, space, systemDark }: { snapshot: UiSnapshot; kind: 'app' | 'space'; space?: Space; systemDark: boolean }) {
  const lock = snapshot.lock
  const target: LockTarget = kind === 'app' || !space ? { scope: 'app' } : { scope: 'space', spaceId: space.id }
  const [phrase, setPhrase] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [until, setUntil] = useState(() => Date.now() + (lock?.retryInMs ?? 0))
  const seconds = useCountdown(until)
  const asked = useRef(false)
  const fieldId = useId()
  // A refused phrase shakes the field twice (lock.css, which leaves it still for « Réduire les animations »); the class goes when the shake ends.
  const [shaking, setShaking] = useState(false)

  const unlock = async (withPhrase: string | undefined) => {
    setBusy(true)
    try {
      const reply = await api().lockUnlock({ target, ...(withPhrase !== undefined ? { phrase: withPhrase } : {}) })
      if (!reply.ok) {
        setMessage(reply.message)
        if (withPhrase !== undefined) setShaking(true)
        if (reply.retryInMs) setUntil(Date.now() + reply.retryInMs)
      }
    } catch (error) {
      // The exception is kept for the log; the page says what happened, in the language of the interface.
      console.warn('[lock] the request failed:', error)
      setMessage(t('errors.erreur-inattendue'))
    } finally {
      // Whatever came of it, the phrase does not stay in the page.
      setPhrase('')
      setBusy(false)
    }
  }

  // Touch ID is offered at once, once; the phrase is there if it does not work.
  useEffect(() => {
    if (asked.current || !lock?.touchId) return
    asked.current = true
    void unlock(undefined)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The handoff (§ 12.1) names the space on screen here, but a locked application gets its spaces under a placeholder name (shared/lock.ts,
  // redactForLock): the names say what the person works on. So the card says what the phrase opens, and names no space.
  const themedSpace = space ?? snapshot.state.spaces.find((s) => s.id === snapshot.state.activeSpaceId) ?? snapshot.state.spaces[0]
  const touchId = lock?.touchId === true

  const card = (
    <form
      className="lu lock-card"
      aria-label={kind === 'app' ? t('lock-screen.lucium-est-verrouille') : t('lock-screen.name-est-verrouille', { name: space?.name ?? t('lock-screen.cet-espace') })}
      onSubmit={(e) => {
        e.preventDefault()
        if (phrase !== '' && seconds === 0) void unlock(phrase)
      }}
      onKeyDown={(e) => {
        // Return in the field unlocks on the key itself, not only through the form's implicit submission (which waits for a character event).
        if (e.key !== 'Enter' || (e.target as HTMLElement).tagName === 'BUTTON') return
        e.preventDefault()
        if (phrase !== '' && seconds === 0 && !busy) void unlock(phrase)
      }}
    >
      <div className="lock-tile">
        <Icon name="lock" size={24} />
      </div>
      <h1>{kind === 'app' ? t('lock-screen.lucium-est-verrouille') : `${space ? spaceGlyph(space) : ''} ${t('lock-screen.name-est-verrouille', { name: space?.name ?? t('lock-screen.cet-espace') })}`}</h1>
      <p className="lock-sub">{kind === 'app' ? t('lock-screen.saisissez-la-phrase-du-verrou-pour-afficher-vos') : t('lock-screen.ses-onglets-sont-masques-et-ses-pages-en-veille')}</p>
      {touchId && (
        <button type="button" className="lu lu-btn primary large lock-button" data-touch-id="" aria-busy={busy || undefined} disabled={busy} onClick={() => void unlock(undefined)}>
          <Icon name="unlock" />
          {t('lock-screen.deverrouiller-avec-touch-id')}
        </button>
      )}
      <div className="lock-phrase">
        {/* With Touch ID the field is the other way in and says so; without it, it is the way in and its name is for screen readers only. */}
        <label htmlFor={fieldId} className={touchId ? 'lock-label' : 'lu-sr'}>
          {touchId ? t('lock-screen.ou-saisir-la-phrase-du-verrou') : t('lock-settings.phrase-du-verrou')}
        </label>
        <input
          id={fieldId}
          className={shaking ? 'lock-field shake' : 'lock-field'}
          type="password"
          placeholder={t('lock-settings.phrase-du-verrou')}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          maxLength={PASSPHRASE_MAX_LENGTH}
          value={phrase}
          aria-invalid={message ? true : undefined}
          onAnimationEnd={() => setShaking(false)}
          onChange={(e) => setPhrase(e.target.value)}
        />
      </div>
      {(message || seconds > 0) && (
        // The alert is said once, when it comes. The seconds that tick are a timer, which a screen reader reads on demand and never by itself:
        // as plain text of the alert they were said again at every second of the wait.
        <p className="lock-message" role="alert">
          {seconds > 0 ? message.replace(waitPattern(), '') : message}
          {seconds > 0 && (
            <span role="timer" aria-live="off">
              {` ${t('lock-service.reessayez-dans-seconds-s', { seconds })}`}
            </span>
          )}
        </p>
      )}
      {/* The main action is Touch ID where there is one; the phrase's button is then the second one, and the main action without it. */}
      <button type="submit" className={`lu lu-btn ${touchId ? 'secondary' : 'primary large'} lock-button`} disabled={busy || phrase === '' || seconds > 0}>
        {t('lock-screen.deverrouiller')}
      </button>
      {/* What the lock is and is not, in the words of the Settings (mock-up W07). */}
      <p className="lock-note">{t('lock-settings.avertissement-fichiers')}</p>
      {/* A forgotten phrase has one way out, outside the window: say it here, where the person is stuck (without Touch ID there is no other). */}
      <details className="lock-note">
        <summary>{t('lock-screen.phrase-oubliee')}</summary>
        {t('lock-screen.phrase-oubliee-aide', { path: lockFilePath(snapshot.platform) })}
      </details>
    </form>
  )

  if (kind === 'space') return <div className="lu lock-stage">{card}</div>
  const themed = themedSpace
  const appearance = themed ? resolveAppearance(themed.theme, systemDark) : 'dark'
  const style = themed ? ({ ...themeVars(themed.theme, appearance) } as CSSProperties) : undefined
  return (
    <div className={`lu shell ${appearance} lock-app`} style={style}>
      {card}
    </div>
  )
}
