import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_GENERATOR, GENERATOR_LENGTH, generatorLengthOf } from '@shared/password-generator'
import { PASSWORD_LIMITS, changePasswordUrl, phraseProblem, type PasswordReply, type PasswordRequest, type PasswordsView } from '@shared/passwords'
import { TOTP_LIMITS } from '@shared/totp'
import { api } from './api'
import { ContactSection } from './ContactSection'
import './site-data.css'
import './passwords.css'
import { t, tp } from '@shared/i18n'
import { ipcErrorText } from '@shared/ipc-error'
import { fieldError } from './field-error'
import { useCountdown } from './use-countdown'
import { enterRuns } from './enter-key'
import { Button, SearchField } from './ui/controls'
import { RowMore } from './ui/RowMore'
import { EmptyState, Sheet } from './ui/surfaces'
import { settingsPath } from '@shared/settings-path'

/** Rows drawn at once: the filter is there to find the others. */
const ROWS_SHOWN = 200

/** The sections under the list, opened by « Nouveau », « Coordonnées » and the « ⋯ » of the sheet: none is open at first, and a second click closes it. */
type Section = 'add' | 'contact' | 'files' | 'vault'
const sectionId = (id: Section): string => `pw-section-${id}`
/** How often the open panel looks at the vault again, to notice that it locked itself. */
const STATUS_POLL_MS = 15_000

const sectionLabel = (id: Section): string => (id === 'add' ? t('passwords-panel.ajouter') : id === 'contact' ? t('contact.section') : id === 'files' ? t('passwords-panel.importer-exporter') : t('passwords-panel.coffre'))

const errorText = ipcErrorText

/** A one-time code in two halves to read it by (« 123 456 »); the digits are the same ones. */
export const groupedCode = (code: string): string => (code.length % 2 === 0 ? `${code.slice(0, code.length / 2)} ${code.slice(code.length / 2)}` : `${code.slice(0, 3)} ${code.slice(3)}`)

/** A value of a sentence that `withBold` draws in bold, wherever the language puts it (a host or a username holds no control character). */
const bold = (value: string): string => `\u0000${value}\u0000`
/** A translated sentence with the values marked by `bold` drawn as <strong>. */
const withBold = (text: string): ReactNode[] => text.split('\u0000').map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part))

/**
 * "Mots de passe…": the vault of the password manager (docs/gestionnaire-mots-de-passe.md). What this panel holds is what the main process
 * sends it: hosts, usernames, counts. A password never comes to it; the one it does hold is what the person types into a field (a new
 * login, a phrase), and it is cleared once the request that used it succeeded, and whenever the vault is seen locked (« Verrouiller », the idle
 * time, the Mac's sleep). Filling is a click on "Remplir" in a row.
 */
/** « Afficher » or « Masquer » beside a password being typed. Its text says what a click does, so it carries no pressed state: with one, a screen reader said « Masquer, enfoncé ». No hook: a test calls it as a function. */
export function RevealButton({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="link-button" onClick={onToggle}>
      {shown ? t('passwords-panel.masquer') : t('passwords-panel.afficher')}
    </button>
  )
}

/** What a row is, in a pill (planche C04). `passkey` is a key of the Mac, read only: the vault lists none yet, so no row says it. */
export function EntryKind({ passkey }: { passkey?: boolean }) {
  return <span className="lu-pill">{passkey ? t('passwords-panel.cle-d-acces-du-mac') : t('passwords-panel.mot-de-passe')}</span>
}

export function PasswordsPanel() {
  const [view, setView] = useState<PasswordsView | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  // The banner of the passwords to change narrows the list to them.
  const [risky, setRisky] = useState(false)
  const [phrase, setPhrase] = useState('')
  const [again, setAgain] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const [section, setSection] = useState<Section | null>(null)
  const [draft, setDraft] = useState({ address: '', username: '', password: '' })
  const [reveal, setReveal] = useState(false)
  // The length as it is typed: it is held to its bounds when the field is left or « Générer » pressed (`generatorLengthOf`).
  const [length, setLength] = useState(String(DEFAULT_GENERATOR.length))
  const [exportPhrase, setExportPhrase] = useState('')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [destroyPhrase, setDestroyPhrase] = useState('')
  /** « Le coffre ne s'ouvre pas ? »: folded, shown, or asking to confirm the empty vault. */
  const [stuck, setStuck] = useState<'no' | 'shown' | 'confirm'>('no')
  const [touchPhrase, setTouchPhrase] = useState('')
  // The one-time code on screen (one at a time), with the time it stops being the code, as a time of this page.
  const [shown, setShown] = useState<{ id: string; code: string; until: number } | null>(null)
  // The row that a key for one-time codes is being added to, what was typed for it, and the row whose key is about to be removed.
  const [totpFor, setTotpFor] = useState<string | null>(null)
  const [totpKey, setTotpKey] = useState('')
  const [removingTotp, setRemovingTotp] = useState<string | null>(null)
  // When another phrase may be tried, as a time of this page: the answer gives a delay once, and the seconds left are counted here.
  const [retryAt, setRetryAt] = useState(0)
  const retrySeconds = useCountdown(retryAt)
  const phraseErrorId = useId()
  const live = useRef(true)
  const search = useRef<HTMLInputElement>(null)
  /** Touch ID is asked by itself once per opening of the panel, not at every focus. */
  const triedTouchId = useRef(false)

  useEffect(
    () => () => {
      live.current = false
    },
    []
  )

  const ask = useCallback(async (request: PasswordRequest): Promise<PasswordReply | null> => {
    setBusy(true)
    try {
      const reply = await api().passwords(request)
      if (live.current) {
        setView(reply.view)
        setRetryAt(reply.view.retryInMs > 0 ? Date.now() + reply.view.retryInMs : 0)
        setFailure(null)
        if (reply.message !== undefined) setMessage(reply.message)
      }
      return reply
    } catch (error) {
      console.warn('[passwords] a request failed:', error instanceof Error ? error.name : typeof error)
      if (live.current) setFailure(errorText(error))
      return null
    } finally {
      if (live.current) setBusy(false)
    }
  }, [])

  useEffect(() => {
    void ask({ kind: 'status' }).then((reply) => {
      // A locked vault with Touch ID on: the fingerprint is asked at once, and the phrase field stays there for when it does not succeed.
      const touch = reply?.view.touchId
      if (triedTouchId.current || reply?.view.vault !== 'locked' || !touch?.enabled || !touch.available) return
      triedTouchId.current = true
      void ask({ kind: 'unlock-touch-id' })
    })
    // The vault may have locked itself meanwhile (the idle time, the Mac's sleep): coming back to the window looks again.
    const onFocus = () => void ask({ kind: 'status' })
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [ask])

  // The vault locks itself while this window stays in front (the idle time): nothing tells the panel, so it looks again by itself, quietly.
  // It does not go through `ask`: no busy state, no message cleared, and a failed look keeps what is shown. A status request does not
  // count as a use of the vault, so the idle lock is not pushed back by this.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') return
      api()
        .passwords({ kind: 'status' })
        .then((reply) => {
          if (live.current) setView(reply.view)
        })
        .catch((error: unknown) => {
          console.warn('[passwords] the silent status look failed:', error instanceof Error ? error.name : typeof error)
        })
    }, STATUS_POLL_MS)
    return () => clearInterval(timer)
  }, [])

  // The filter appears after the sheet (the vault was locked, or its first answer was not there yet): it takes the focus then.
  const searchable = view?.enabled === true && view.vault === 'unlocked' && view.entries.length > 0
  useEffect(() => {
    if (searchable) search.current?.focus()
  }, [searchable])

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const entries = view?.entries ?? []
    // By the verdicts the main process sends: no password comes here to be looked at.
    const narrowed = risky && entries.some((row) => row.weak || row.reused)
    return entries.filter((row) => (!narrowed || row.weak || row.reused) && (q === '' || row.host.toLowerCase().includes(q) || row.username.toLowerCase().includes(q)))
  }, [view, filter, risky])

  const forget = useCallback(() => {
    setShown(null)
    setTotpFor(null)
    setTotpKey('')
    setRemovingTotp(null)
    setPhrase('')
    setAgain('')
    setCurrent('')
    setNext('')
    setExportPhrase('')
    setDestroyPhrase('')
    setTouchPhrase('')
    setDraft((d) => ({ ...d, password: '' }))
    setReveal(false)
  }, [])

  // A vault seen locked keeps nothing of what was typed while it was open (a phrase to change, to export or to delete with, a generated password):
  // the sections that held them are gone from the screen, and their texts would stay in the page for as long as the panel does.
  const vault = view?.vault
  useEffect(() => {
    if (vault === 'locked') forget()
  }, [vault, forget])

  // The code on screen is asked for again when its time is over: the digits shown are always the ones of now, never an old one left on screen.
  const shownSeconds = useCountdown(shown?.until ?? 0)
  const showCode = useCallback(
    async (id: string, auto = false) => {
      const reply = await ask(auto ? { kind: 'totp-code', id, auto: true } : { kind: 'totp-code', id })
      if (!live.current) return
      setShown(reply?.totp ? { id, code: reply.totp.code, until: Date.now() + reply.totp.msLeft } : null)
    },
    [ask]
  )
  const shownId = shown?.id
  useEffect(() => {
    if (shownId !== undefined && shownSeconds === 0) void showCode(shownId, true)
  }, [shownId, shownSeconds, showCode])

  if (failure !== null) {
    return (
      <PasswordsSheet actions={<Button variant="secondary" onClick={() => api().closeOverlay()}>{t('passwords-panel.fermer')}</Button>}>
        <p className="muted warning" role="alert">
          {t('passwords-panel.le-gestionnaire-ne-repond-pas-failure', { failure })}
        </p>
      </PasswordsSheet>
    )
  }
  if (view === null) {
    return (
      <PasswordsSheet actions={<Button variant="secondary" onClick={() => api().closeOverlay()}>{t('passwords-panel.fermer')}</Button>}>
        <div role="status">
          <EmptyState icon="fingerprint" title={t('passwords-panel.lecture')}>
            {t('passwords-panel.un-instant')}
          </EmptyState>
        </div>
      </PasswordsSheet>
    )
  }
  if (!view.enabled) {
    return (
      <PasswordsSheet actions={<Button variant="secondary" autoFocus onClick={() => api().closeOverlay()}>{t('passwords-panel.fermer')}</Button>}>
        <p className="muted">{t('passwords-panel.gestionnaire-desactive', { settingsPath: settingsPath('passwords') })}</p>
      </PasswordsSheet>
    )
  }

  const unlocked = view.vault === 'unlocked'
  const toChange = view.entries.filter((row) => row.weak || row.reused).length
  /** A pill of a row opens the entry: its « ⋯ », where the password is changed. */
  const openEntry = (pill: HTMLElement) => pill.closest('li')?.querySelector<HTMLElement>('[data-action="more"]')?.click()
  const waiting = retrySeconds > 0
  // Why « Créer le coffre » cannot be pressed: the phrase itself, then the second one once it is typed and differs.
  const phraseHint = phrase !== '' ? (phraseProblem(phrase) ?? (again !== '' && again !== phrase ? t('passwords-panel.les-deux-phrases-ne-sont-pas-identiques') : null)) : null
  const phraseError = fieldError(phraseErrorId, phraseHint !== null)
  const touchReady = view.touchId.enabled && view.touchId.available
  const captured = view.capture ? { username: bold(view.capture.username === '' ? t('passwords-panel.sans-identifiant') : view.capture.username), host: bold(view.capture.host) } : undefined

  const create = async () => {
    if (phrase !== again) return setMessage(t('passwords-panel.les-deux-phrases-ne-sont-pas-identiques'))
    const reply = await ask({ kind: 'create', phrase })
    if (reply?.ok) forget()
  }
  const unlock = async () => {
    const reply = await ask({ kind: 'unlock', phrase })
    if (reply?.ok) forget()
    else setPhrase('')
  }
  const unlockPrevious = async () => {
    const reply = await ask({ kind: 'unlock-previous', phrase })
    if (reply?.ok) {
      forget()
      setStuck('no')
    } else setPhrase('')
  }
  const startEmpty = async () => {
    const reply = await ask({ kind: 'set-aside' })
    if (!reply?.ok) return
    forget()
    setStuck('no')
  }
  const add = async () => {
    const reply = await ask({ kind: 'add', address: draft.address, username: draft.username, password: draft.password })
    if (reply?.ok) {
      setDraft({ address: '', username: '', password: '' })
      setReveal(false)
      setSection(null)
    }
  }
  const generate = async () => {
    const held = generatorLengthOf(length)
    setLength(String(held))
    const reply = await ask({ kind: 'generate', options: { ...DEFAULT_GENERATOR, length: held } })
    if (reply?.password !== undefined) {
      setDraft((d) => ({ ...d, password: reply.password! }))
      setReveal(true)
    }
  }
  const saveTotp = async (id: string) => {
    const reply = await ask({ kind: 'totp-set', id, secret: totpKey })
    if (reply?.ok) {
      setTotpKey('')
      setTotpFor(null)
    }
  }
  const fill = async (id: string) => {
    const reply = await ask({ kind: 'fill', id })
    if (reply?.ok) api().closeOverlay()
  }
  /** The site's own page, in a new tab: the sheet closes so that it is seen. */
  const changePassword = async (url: string) => {
    try {
      await api().dispatch({ type: 'tab/open', url })
      api().closeOverlay()
    } catch (error) {
      console.warn('[passwords] cannot open the page to change a password:', error instanceof Error ? error.name : typeof error)
      if (live.current) setMessage(errorText(error))
    }
  }
  const fillButton = (row: PasswordsView['entries'][number], here: boolean) => (
    <button type="button" className="button" disabled={busy || !here} title={here ? t('passwords-panel.remplir-la-page') : t('passwords-panel.l-adresse-de-la-page-n-est-pas-exactement-celle')} aria-label={t('passwords-panel.remplir-username-sur-host', { username: row.username, host: row.host })} onClick={() => void fill(row.id)}>
      {t('passwords-panel.remplir')}
    </button>
  )

  return (
    <PasswordsSheet
      busy={busy}
      count={unlocked ? String(view.entries.length) : undefined}
      tools={
        unlocked ? (
          <>
            {view.entries.length > 0 && <SearchField label={t('passwords-panel.filtrer-les-identifiants')} value={filter} onChange={setFilter} inputRef={search} autoFocus />}
            <RowMore label={t('passwords-panel.actions-du-coffre')}>
              {(['files', 'vault'] as const).map((id) => (
                <button key={id} type="button" className="link-button" data-action={`section-${id}`} aria-expanded={section === id} onClick={() => setSection(section === id ? null : id)}>
                  {sectionLabel(id)}
                </button>
              ))}
            </RowMore>
          </>
        ) : undefined
      }
      footStart={
        unlocked ? (
          <Button variant="text" dataAction="import-csv" disabled={busy} onClick={() => void ask({ kind: 'import-csv' })}>
            {t('passwords-panel.importer-un-fichier-csv')}
          </Button>
        ) : undefined
      }
      actions={
        <>
          {unlocked && (
            <Button dataAction="new-entry" expanded={section === 'add'} disabled={busy} onClick={() => setSection(section === 'add' ? null : 'add')}>
              {t('passwords-panel.nouveau')}
            </Button>
          )}
          {unlocked && (
            <Button disabled={busy} onClick={() => void ask({ kind: 'lock' })}>
              {t('passwords-panel.verrouiller')}
            </Button>
          )}
          <Button variant="secondary" onClick={() => api().closeOverlay()}>
            {t('passwords-panel.fermer')}
          </Button>
        </>
      }
    >
      {view.capture && (
        <div className="passwords-capture" role="group" aria-label={t('passwords-panel.identifiant-a-enregistrer')}>
          <p>
            {withBold(view.capture.kind === 'update' ? t('passwords-panel.mettre-a-jour-le-mot-de-passe-de-username-pour-host', captured) : t('passwords-panel.enregistrer-le-mot-de-passe-de-username-pour-host', captured))}
          </p>
          <div className="row end">
            <button type="button" className="link-button" disabled={busy} onClick={() => void ask({ kind: 'capture', op: 'never', offer: view.capture!.offer })}>
              {t('passwords-panel.ne-plus-proposer')}
            </button>
            <button className="button" disabled={busy} onClick={() => void ask({ kind: 'capture', op: 'dismiss', offer: view.capture!.offer })}>
              {t('passwords-panel.ignorer')}
            </button>
            <button className="button primary" disabled={busy || !unlocked} title={unlocked ? undefined : t('passwords-panel.deverrouillez-le-coffre-d-abord')} onClick={() => void ask({ kind: 'capture', op: 'confirm', offer: view.capture!.offer })}>
              {view.capture.kind === 'update' ? t('passwords-panel.mettre-a-jour') : t('passwords-panel.enregistrer')}
            </button>
          </div>
          {!unlocked && <p className="muted">{view.vault === 'none' ? t('passwords-panel.creez-le-coffre-ci-dessous-puis-enregistrez') : t('passwords-panel.deverrouillez-le-coffre-ci-dessous-puis')}</p>}
        </div>
      )}

      {view.vault === 'none' && (
        <div className="passwords-form" role="group" aria-label={t('passwords-panel.creer-le-coffre')} onKeyDown={enterRuns(!busy && phraseProblem(phrase) === null && phrase === again, () => void create())}>
          <p className="muted">{t('passwords-panel.coffre-chiffre-sur-ce-mac')}</p>
          <label className="field-label" htmlFor="pw-phrase">
            {t('passwords-panel.phrase-du-coffre-phrasemin-caracteres-au-moins', { phraseMin: PASSWORD_LIMITS.phraseMin })}
          </label>
          <input id="pw-phrase" className="field" type="password" autoFocus autoComplete="off" spellCheck={false} maxLength={PASSWORD_LIMITS.phraseMax} value={phrase} onChange={(e) => setPhrase(e.target.value)} {...phraseError.field} />
          <label className="field-label" htmlFor="pw-again">
            {t('passwords-panel.la-meme-phrase-encore-une-fois')}
          </label>
          <input id="pw-again" className="field" type="password" autoComplete="off" spellCheck={false} maxLength={PASSWORD_LIMITS.phraseMax} value={again} onChange={(e) => setAgain(e.target.value)} />
          {phraseHint && (
            <p className="muted warning" {...phraseError.message}>
              {phraseHint}
            </p>
          )}
          <div className="row end">
            <button className="button primary" type="button" aria-describedby={phraseHint ? phraseErrorId : undefined} disabled={busy || phraseProblem(phrase) !== null || phrase !== again} onClick={() => void create()}>
              {t('passwords-panel.creer-le-coffre')}
            </button>
          </div>
        </div>
      )}

      {view.vault === 'locked' && (
        <div className="passwords-form" role="group" aria-label={t('passwords-panel.deverrouiller')} onKeyDown={enterRuns(!busy && !waiting && phrase !== '', () => void unlock())}>
          <EmptyState icon={touchReady ? 'fingerprint' : 'lock'} title={t('passwords-panel.ouvrir-le-coffre')}>
            {touchReady ? t('passwords-panel.touch-id-ou-phrase') : t('passwords-panel.saisissez-la-phrase')}
          </EmptyState>
          <label className="field-label" htmlFor="pw-phrase">
            {t('passwords-panel.phrase-du-coffre')}
          </label>
          <input id="pw-phrase" className="field" type="password" autoFocus autoComplete="off" spellCheck={false} maxLength={PASSWORD_LIMITS.phraseMax} value={phrase} onChange={(e) => setPhrase(e.target.value)} />
          {waiting && (
            <p id={phraseErrorId} className="muted warning">
              {t('passwords-panel.trop-d-essais-patientez-seconds-s', { seconds: retrySeconds })}
            </p>
          )}
          <div className="row end">
            {touchReady && (
              <button
                type="button"
                className="button"
                disabled={busy}
                aria-label={t('pwd-touch.bouton-aria')}
                onClick={async () => {
                  const reply = await ask({ kind: 'unlock-touch-id' })
                  if (reply?.ok) forget()
                }}
              >
                {t('pwd-touch.bouton')}
              </button>
            )}
            <button className="button primary" type="button" aria-describedby={waiting ? phraseErrorId : undefined} disabled={busy || waiting || phrase === ''} onClick={() => void unlock()}>
              {t('passwords-panel.deverrouiller')}
            </button>
          </div>
        </div>
      )}

      {view.vault === 'locked' && (
        <div className="passwords-form" role="group" aria-label={t('passwords-panel.coffre-bloque')}>
          <div className="row">
            <button type="button" className="button" aria-expanded={stuck !== 'no'} onClick={() => setStuck(stuck === 'no' ? 'shown' : 'no')}>
              {t('passwords-panel.coffre-bloque')}
            </button>
          </div>
          {stuck === 'shown' && (
            <>
              {view.previous && (
                <>
                  <p className="muted">{t('passwords-panel.copie-precedente-aide')}</p>
                  <div className="row">
                    <button type="button" className="button" disabled={busy || waiting || phrase === ''} onClick={() => void unlockPrevious()}>
                      {t('passwords-panel.copie-precedente')}
                    </button>
                  </div>
                </>
              )}
              <p className="muted">{t('passwords-panel.coffre-vide-aide')}</p>
              <div className="row">
                <button type="button" className="button" disabled={busy} onClick={() => setStuck('confirm')}>
                  {t('passwords-panel.coffre-vide')}
                </button>
              </div>
            </>
          )}
          {stuck === 'confirm' && (
            <>
              <p className="muted warning" role="alert">
                {t(view.touchId.enabled ? 'passwords-panel.coffre-vide-confirmer-touch-id' : 'passwords-panel.coffre-vide-confirmer')}
              </p>
              <div className="row">
                <button type="button" className="button" autoFocus onClick={() => setStuck('shown')}>
                  {t('cmd.annuler')}
                </button>
                <button type="button" className="button passwords-danger" disabled={busy} onClick={() => void startEmpty()}>
                  {t('passwords-panel.mettre-de-cote')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {unlocked && (
        <>
          {view.page?.host ? (
            <p className="muted passwords-page">
              {withBold(t('passwords-panel.page-host', { host: bold(view.page.host) }))}
              {' · '}
              {view.page.fillable
                ? view.page.matching.length > 0
                  ? tp('passwords-panel.identifiants-pour-cette-adresse', view.page.matching.length)
                  : t('passwords-panel.aucun-identifiant-pour-cette-adresse-exacte')
                : (view.page.reason ?? t('passwords-panel.rien-ne-peut-etre-rempli-ici'))}
            </p>
          ) : (
            <p className="muted passwords-page">{view.page?.reason ?? t('pwd.aucune-page-a-remplir')}</p>
          )}
          {toChange > 0 && (
            <div className="passwords-risk">
              <span>{tp('passwords-panel.a-changer', toChange)}</span>
              <button type="button" className="link-button" data-action="risky" aria-pressed={risky} onClick={() => setRisky(!risky)}>
                {risky ? t('passwords-panel.tout-afficher') : t('passwords-panel.afficher-a-changer')}
              </button>
            </div>
          )}
          {rows.length === 0 ? (
            <p className="muted">{view.entries.length === 0 ? t('passwords-panel.le-coffre-est-vide') : t('passwords-panel.aucun-identifiant-ne-correspond')}</p>
          ) : (
            <ul className="passwords-list lu-lined" aria-label={t('passwords-panel.identifiants')}>
              {rows.slice(0, ROWS_SHOWN).map((row) => {
                const here = view.page?.matching.includes(row.id) === true
                const change = changePasswordUrl(row.origin)
                return (
                  <li key={row.id} className={`passwords-row ${here ? 'here' : ''}`}>
                    <span className="passwords-initial" aria-hidden="true">
                      {(row.host.replace(/^www\./, '').charAt(0) || '?').toUpperCase()}
                    </span>
                    <div className="passwords-name">
                      <span className="passwords-host" title={row.origin}>
                        {row.host}
                      </span>
                      <span className="muted">{row.username === '' ? t('passwords-panel.sans-identifiant') : row.username}</span>
                    </div>
                    {row.weak || row.reused ? (
                      <span className="passwords-health">
                        {row.weak && (
                          <button type="button" className="passwords-flag lu-pill attention" title={t('passwords-panel.faible-aide')} onClick={(event) => openEntry(event.currentTarget)}>
                            {t('passwords-panel.faible')}
                          </button>
                        )}
                        {row.reused && (
                          <button type="button" className="passwords-flag lu-pill attention" title={t('passwords-panel.reutilise-aide')} onClick={(event) => openEntry(event.currentTarget)}>
                            {t('passwords-panel.reutilise')}
                          </button>
                        )}
                      </span>
                    ) : (
                      <EntryKind />
                    )}
                    {removing === row.id ? (
                      <>
                        {/* The safe answer has the focus; the row's « ⋯ » is gone while it is asked. */}
                        <button key="keep" type="button" className="link-button" autoFocus onClick={() => (setRemoving(null), search.current?.focus())}>
                          {t('passwords-panel.annuler')}
                        </button>
                        <button
                          key="remove"
                          type="button"
                          className="link-button passwords-danger"
                          disabled={busy}
                          onClick={async () => {
                            await ask({ kind: 'remove', id: row.id })
                            setRemoving(null)
                            search.current?.focus()
                          }}
                        >
                          {t('passwords-panel.supprimer')}
                        </button>
                      </>
                    ) : (
                      <>
                        {/* « Remplir » stands out on the row of the page's own address; elsewhere it waits, off, in the card of « ⋯ ». */}
                        {here && fillButton(row, here)}
                        <RowMore label={t('passwords-panel.actions-de-username-sur-host', { username: row.username, host: row.host })}>
                          {!here && fillButton(row, here)}
                          <button type="button" className="link-button" disabled={busy} aria-label={t('passwords-panel.copier-le-mot-de-passe-de-username-sur-host', { username: row.username, host: row.host })} onClick={() => void ask({ kind: 'copy-password', id: row.id })}>
                            {t('passwords-panel.copier-mdp')}
                          </button>
                          {change !== null && (
                            <button type="button" className="link-button" disabled={busy} aria-label={t('passwords-panel.changer-le-mot-de-passe-de-username-sur-host', { username: row.username, host: row.host })} onClick={() => void changePassword(change)}>
                              {t('passwords-panel.changer-le-mot-de-passe')}
                            </button>
                          )}
                          {row.totp ? (
                            <button type="button" className="link-button" disabled={busy} aria-expanded={shown?.id === row.id} aria-label={t('passwords-panel.totp-code-de-username-sur-host', { username: row.username, host: row.host })} onClick={() => (shown?.id === row.id ? setShown(null) : void showCode(row.id))}>
                              {shown?.id === row.id ? t('passwords-panel.totp-cacher-le-code') : t('passwords-panel.totp-code')}
                            </button>
                          ) : (
                            <button type="button" className="link-button" disabled={busy} aria-expanded={totpFor === row.id} aria-label={t('passwords-panel.totp-ajouter-a-username-sur-host', { username: row.username, host: row.host })}
                              // Opening a closed field starts from what the save, the cancel or the lock left (empty); closing it or going to another row drops what was typed.
                              onClick={() => {
                                if (totpFor !== null) setTotpKey('')
                                setTotpFor(totpFor === row.id ? null : row.id)
                              }}
                            >
                              {t('passwords-panel.totp-ajouter')}
                            </button>
                          )}
                          <button type="button" className="link-button passwords-danger" disabled={busy} aria-label={t('passwords-panel.supprimer-username-sur-host', { username: row.username, host: row.host })} onClick={() => setRemoving(row.id)}>
                            {t('passwords-panel.supprimer')}
                          </button>
                        </RowMore>
                      </>
                    )}
                    {row.totp && shown?.id === row.id && (
                      <div className="passwords-totp">
                        <span className="passwords-code">
                          {groupedCode(shown.code)}
                        </span>
                        <span className="muted">{t('passwords-panel.totp-valable-seconds-s', { seconds: shownSeconds })}</span>
                        <button type="button" className="button" disabled={busy} aria-label={t('passwords-panel.totp-copier-le-code-de-username-sur-host', { username: row.username, host: row.host })} onClick={() => void ask({ kind: 'totp-copy', id: row.id })}>
                          {t('passwords-panel.totp-copier')}
                        </button>
                        {removingTotp === row.id ? (
                          <>
                            <button type="button" className="link-button" disabled={busy} onClick={() => setRemovingTotp(null)}>
                              {t('passwords-panel.annuler')}
                            </button>
                            <button
                              type="button"
                              className="link-button passwords-danger"
                              disabled={busy}
                              aria-label={t('passwords-panel.totp-retirer-de-username-sur-host', { username: row.username, host: row.host })}
                              onClick={async () => {
                                const reply = await ask({ kind: 'totp-remove', id: row.id })
                                setRemovingTotp(null)
                                if (reply?.ok) setShown(null)
                              }}
                            >
                              {t('passwords-panel.totp-retirer')}
                            </button>
                          </>
                        ) : (
                          <button type="button" className="link-button" disabled={busy} aria-label={t('passwords-panel.totp-retirer-de-username-sur-host', { username: row.username, host: row.host })} onClick={() => setRemovingTotp(row.id)}>
                            {t('passwords-panel.totp-retirer')}
                          </button>
                        )}
                      </div>
                    )}
                    {!row.totp && totpFor === row.id && (
                      <div className="passwords-totp passwords-form" role="group" aria-label={t('passwords-panel.totp-cle')} onKeyDown={enterRuns(!busy && totpKey.trim() !== '', () => void saveTotp(row.id))}>
                        <label className="field-label" htmlFor={`pw-totp-${row.id}`}>
                          {t('passwords-panel.totp-cle')}
                        </label>
                        <input id={`pw-totp-${row.id}`} className="field" type="password" autoFocus autoComplete="off" spellCheck={false} maxLength={TOTP_LIMITS.inputMax} value={totpKey} onChange={(e) => setTotpKey(e.target.value)} />
                        <p className="muted">{t('passwords-panel.totp-cle-aide')}</p>
                        <div className="row end">
                          <button type="button" className="button" disabled={busy} onClick={() => (setTotpKey(''), setTotpFor(null))}>
                            {t('passwords-panel.annuler')}
                          </button>
                          <button type="button" className="button primary" disabled={busy || totpKey.trim() === ''} onClick={() => void saveTotp(row.id)}>
                            {t('passwords-panel.totp-enregistrer-la-cle')}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {rows.length > ROWS_SHOWN && <p className="muted">{t('passwords-panel.shown-identifiants-sur-count-filtrez', { shown: ROWS_SHOWN, count: rows.length })}</p>}

          {/* Disclosures, not tabs: none is open at first and a second click closes the open one, which a tab list
              cannot do. Each button says whether its section is shown and names it. */}
          {view.contact !== undefined && (
            <div className="passwords-tabs">
              <button type="button" aria-expanded={section === 'contact'} aria-controls={section === 'contact' ? sectionId('contact') : undefined} className={`link-button ${section === 'contact' ? 'on' : ''}`} onClick={() => setSection(section === 'contact' ? null : 'contact')}>
                {sectionLabel('contact')}
              </button>
            </div>
          )}

          {section === 'add' && (
            <div id={sectionId('add')} role="group" aria-label={sectionLabel('add')} className="passwords-form" onKeyDown={enterRuns(!busy && draft.address.trim() !== '' && draft.password !== '', () => void add())}>
              <input className="field" autoFocus spellCheck={false} aria-label={t('passwords-panel.adresse-du-site')} placeholder={t('passwords-panel.adresse-du-site-exemple-fr')} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
              <input className="field" spellCheck={false} autoComplete="off" aria-label={t('passwords-panel.identifiant')} placeholder={t('passwords-panel.identifiant')} value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} />
              <div className="passwords-secret">
                <input className="field" type={reveal ? 'text' : 'password'} spellCheck={false} autoComplete="new-password" aria-label={t('panels.mot-de-passe')} placeholder={t('panels.mot-de-passe')} value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} />
                <RevealButton shown={reveal} onToggle={() => setReveal(!reveal)} />
              </div>
              <div className="passwords-generator">
                <label className="muted" htmlFor="pw-length">
                  {t('passwords-panel.longueur')}
                </label>
                <input id="pw-length" className="field" type="number" min={GENERATOR_LENGTH.min} max={GENERATOR_LENGTH.max} value={length} onChange={(e) => setLength(e.target.value)} onBlur={() => setLength(String(generatorLengthOf(length)))} />
                <button type="button" className="button" disabled={busy} onClick={() => void generate()}>
                  {t('passwords-panel.generer')}
                </button>
              </div>
              <div className="row end">
                <button className="button primary" type="button" disabled={busy || draft.address.trim() === '' || draft.password === ''} onClick={() => void add()}>
                  {t('passwords-panel.enregistrer')}
                </button>
              </div>
            </div>
          )}

          {section === 'contact' && view.contact && <ContactSection key={String(view.contact.enabled)} id={sectionId('contact')} contact={view.contact} busy={busy} ask={ask} />}

          {section === 'files' && (
            <div id={sectionId('files')} role="region" aria-label={sectionLabel('files')} className="passwords-form">
              <p className="muted">{t('passwords-panel.un-csv-d-export-d-un-navigateur-de')}</p>
              <div className="row">
                <button className="button" disabled={busy} onClick={() => void ask({ kind: 'import-csv' })}>
                  {t('passwords-panel.importer-un-csv')}
                </button>
              </div>
              <label className="field-label" htmlFor="pw-export">
                {t('passwords-panel.phrase-de-l-export-phrasemin-caracteres-au-moins', { phraseMin: PASSWORD_LIMITS.phraseMin })}
              </label>
              <input id="pw-export" className="field" type="password" autoComplete="off" spellCheck={false} maxLength={PASSWORD_LIMITS.phraseMax} value={exportPhrase} onChange={(e) => setExportPhrase(e.target.value)} />
              <div className="row">
                <button
                  className="button"
                  disabled={busy || phraseProblem(exportPhrase) !== null}
                  onClick={async () => {
                    const reply = await ask({ kind: 'export', phrase: exportPhrase })
                    if (reply?.ok) setExportPhrase('')
                  }}
                >
                  {t('passwords-panel.exporter-chiffre')}
                </button>
                <button
                  className="button"
                  disabled={busy || exportPhrase === ''}
                  onClick={async () => {
                    const reply = await ask({ kind: 'import-export', phrase: exportPhrase })
                    if (reply?.ok) setExportPhrase('')
                  }}
                >
                  {t('passwords-panel.importer-un-export-chiffre')}
                </button>
              </div>
            </div>
          )}

          {section === 'vault' && (
            <div id={sectionId('vault')} role="region" aria-label={sectionLabel('vault')} className="passwords-form">
              <p className="muted">{t('passwords-panel.le-coffre-se-verrouille-tout-seul-apres-minutes', { minutes: PASSWORD_LIMITS.autoLockMs / 60000 })}</p>
              <div className="row">
                <button className="button" disabled={busy} onClick={() => void ask({ kind: 'lock' })}>
                  {t('passwords-panel.verrouiller-maintenant')}
                </button>
              </div>
              {view.touchId.enabled ? (
                <>
                  <p className="field-label">{t('pwd-touch.titre')}</p>
                  <p className="muted">{t('pwd-touch.explication-active')}</p>
                  <div className="row">
                    <button className="button" disabled={busy} onClick={() => void ask({ kind: 'touch-id-off' })}>
                      {t('pwd-touch.desactiver')}
                    </button>
                  </div>
                </>
              ) : view.touchId.available ? (
                <>
                  <label className="field-label" htmlFor="pw-touch">
                    {t('pwd-touch.titre')}
                  </label>
                  <p className="muted">{t('pwd-touch.explication-inactive')}</p>
                  <input id="pw-touch" className="field" type="password" autoComplete="off" spellCheck={false} maxLength={PASSWORD_LIMITS.phraseMax} aria-label={t('pwd-touch.phrase-pour-activer')} placeholder={t('pwd-touch.phrase-pour-activer')} value={touchPhrase} onChange={(e) => setTouchPhrase(e.target.value)} />
                  <div className="row">
                    <button
                      className="button"
                      disabled={busy || touchPhrase === ''}
                      onClick={async () => {
                        await ask({ kind: 'touch-id-on', phrase: touchPhrase })
                        setTouchPhrase('')
                      }}
                    >
                      {t('pwd-touch.activer')}
                    </button>
                  </div>
                </>
              ) : (
                <p className="muted">{t(view.touchId.installed ? 'pwd-touch.pas-maintenant-court' : 'pwd-touch.indisponible-court')}</p>
              )}
              <label className="field-label" htmlFor="pw-current">
                {t('passwords-panel.changer-la-phrase')}
              </label>
              <input id="pw-current" className="field" type="password" autoComplete="off" aria-label={t('passwords-panel.phrase-actuelle')} placeholder={t('passwords-panel.phrase-actuelle')} value={current} onChange={(e) => setCurrent(e.target.value)} />
              <input className="field" type="password" autoComplete="off" aria-label={t('passwords-panel.nouvelle-phrase')} placeholder={t('passwords-panel.nouvelle-phrase-phrasemin-caracteres-au-moins', { phraseMin: PASSWORD_LIMITS.phraseMin })} value={next} onChange={(e) => setNext(e.target.value)} />
              <div className="row">
                <button
                  className="button"
                  disabled={busy || current === '' || phraseProblem(next) !== null}
                  onClick={async () => {
                    const reply = await ask({ kind: 'change-phrase', current, next })
                    if (reply?.ok) {
                      setCurrent('')
                      setNext('')
                    }
                  }}
                >
                  {t('passwords-panel.changer-la-phrase')}
                </button>
              </div>
              <label className="field-label" htmlFor="pw-destroy">
                {t('passwords-panel.supprimer-le-coffre-et-tous-ses-identifiants')}
              </label>
              <input id="pw-destroy" className="field" type="password" autoComplete="off" aria-label={t('passwords-panel.phrase-du-coffre-pour-le-supprimer')} placeholder={t('passwords-panel.phrase-du-coffre')} value={destroyPhrase} onChange={(e) => setDestroyPhrase(e.target.value)} />
              <div className="row">
                <button
                  className="button passwords-danger"
                  disabled={busy || destroyPhrase === ''}
                  onClick={async () => {
                    const reply = await ask({ kind: 'destroy', phrase: destroyPhrase })
                    setDestroyPhrase('')
                    if (reply?.ok) setSection(null)
                  }}
                >
                  {t('passwords-panel.supprimer-le-coffre')}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {message && (
        <p className="muted" role="status">
          {message}
        </p>
      )}

    </PasswordsSheet>
  )
}

/** The window of the passwords: the shared Sheet, its body in the layout of the panel. Escape and the layer close it. */
function PasswordsSheet({ busy, count, tools, footStart, actions, children }: { busy?: boolean; count?: string; tools?: ReactNode; footStart?: ReactNode; actions: ReactNode; children: ReactNode }) {
  return (
    <Sheet width={520} name="passwords" icon="key" title={t('passwords-panel.mots-de-passe')} count={count} tools={tools} busy={busy} footStart={footStart} actions={actions} onCancel={() => api().closeOverlay()}>
      <div className="sitedata passwords">{children}</div>
    </Sheet>
  )
}
