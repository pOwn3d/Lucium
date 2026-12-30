// Settings › Synchronisation, the part between the devices of one person (docs/synchronisation.md §19, §33): the switch, then the way in. The first device is two steps:
// the folder and a phrase typed once (with a gauge), then the pairing code, big and copyable. The next one pastes the code and types the phrase. Then the state, the
// devices read in the folder, and the way out. The folder itself lives in the main process (src/main/sync/mac-folder.ts): this part draws the view it is given and asks.
// The phrase typed here goes with one request and is wiped from the page at once; it is not logged or shown again, and the page keeps none of it (the main process seals it
// in the keychain only when the person turns that switch on). The pairing code (§33.5) is drawn by the main
// process: the page shows it only on the sheet of step 2, keeps it in this component's state and nowhere else (no storage, no address, no log), and wipes the field
// where one is pasted as soon as it is sent. The files are sealed with the code and the phrase together: neither alone opens them.

import { useEffect, useState } from 'react'
import { getLanguage, t, tp } from '@shared/i18n'
import { FOLDER_PHRASE_LIMIT, isCodeText, type FolderConflict, type FolderFileReport, type FolderView, type SyncRequest } from '@shared/sync-ipc'
import { passphraseState } from '@shared/ui-logic'
import { api } from './api'
import { Check, Group, Row } from './settings-parts'
import { SyncConflictSheet } from './SyncConflictSheet'

/** Sends one request; answers the code the reply carried (only the requests of the code get one), or null. */
type Ask = (request: SyncRequest) => Promise<string | null>

/** The least length the seal takes (`MAC_SYNC_PASSPHRASE_MIN` of the main process, held together by a test). */
export const FOLDER_PASSPHRASE_MIN = 12

const when = (ms: number): string => new Date(ms).toLocaleString(getLanguage(), { dateStyle: 'medium', timeStyle: 'short' })

/** The line of state. The phrase just given and not read yet is not said as missing. */
function stateText({ status, hasPassphrase }: FolderView): string {
  switch (status.state) {
    case 'off': return t('sync.folder-reading')
    case 'no-folder': return t('sync.folder-no-folder')
    case 'no-passphrase': return t(hasPassphrase ? 'sync.folder-reading' : 'sync.folder-no-passphrase')
    case 'app-locked': return t('sync.folder-locked')
    case 'folder-missing': return t('sync.folder-missing')
    case 'no-keychain': return t('sync.unavailable')
    case 'identity-unreadable': return t('sync.folder-identity-unreadable')
    case 'too-many-files': return t('sync.folder-too-many')
    case 'not-joined': return t('sync.folder-not-joined')
    case 'clone': return t('sync.folder-clone')
    case 'failed': return t('sync.folder-failed')
    case 'ok': return t('sync.folder-ok', { date: when(status.at ?? 0) })
  }
}

const FILE_STATE: Record<FolderFileReport['state'], () => string> = {
  read: () => t('sync.folder-file-read'),
  'not-downloaded': () => t('sync.folder-file-not-downloaded'),
  'old-version': () => t('sync.folder-file-old'),
  'wrong-passphrase': () => t('sync.folder-file-wrong-passphrase'),
  newer: () => t('sync.folder-file-newer'),
  unreadable: () => t('sync.folder-file-unreadable'),
  listed: () => t('sync.folder-file-listed')
}

/** One file of the folder: the name its Mac gave itself (isolated: it is a text another machine wrote), its state, its number, its date and its name on the disk. */
function FileRow({ file }: { file: FolderFileReport }) {
  const facts = [
    FILE_STATE[file.state](),
    ...(file.sequence !== undefined ? [t('sync.folder-file-sequence', { number: file.sequence })] : []),
    ...(file.writtenAt !== undefined ? [t('sync.folder-file-written', { date: when(file.writtenAt) })] : []),
    `lucium-sync-${file.id}.json`
  ]
  // Not the hint of the row: a date written « 16 déc. 2026 » would be cut there as the end of a sentence.
  return (
    <Row
      label={
        <>
          {file.name !== undefined ? <bdi className="sync-device-name">{file.name}</bdi> : <span className="muted">{t('sync.folder-file-unnamed')}</span>}
          <div className="pref-hint">{facts.join(' · ')}</div>
        </>
      }
    />
  )
}

/** A code as groups of four characters (the last holds the two that remain): spaces to read it, dashes to copy it. The seal reads both the same (`readFolderCode`). */
export function groupedCode(code: string, separator: string): string {
  return (code.replace(/[^A-Za-z0-9]/g, '').match(/.{1,4}/g) ?? []).join(separator)
}

/** The word of each filled length of the gauge of the phrase; the colour only backs it up (`data-level`). */
const GAUGE_WORD: Record<1 | 2 | 3 | 4, () => string> = {
  1: () => t('sync.folder-gauge-short'),
  2: () => t('sync.folder-gauge-fair'),
  3: () => t('sync.folder-gauge-strong'),
  4: () => t('sync.folder-gauge-very-strong')
}

/** The phrase of the group, typed once: its field, the way to see what was typed, and the gauge (length only: it promises nothing about how hard the phrase is to guess). */
function PhraseField({ label, hint, value, onChange, onEnter, gauge }: { label: string; hint: string; value: string; onChange: (value: string) => void; onEnter: () => void; gauge: boolean }) {
  const [shown, setShown] = useState(false)
  const { segments } = passphraseState(value, value)
  return (
    <>
      <Row label={label} hint={hint} className="lock-form">
        <input className="field" type={shown ? 'text' : 'password'} data-folder="passphrase" aria-label={label} autoComplete="off" spellCheck={false} maxLength={FOLDER_PHRASE_LIMIT} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onEnter()} />
        <button type="button" className="button" aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? t('sync.folder-phrase-hide') : t('sync.folder-phrase-show')}
        </button>
      </Row>
      {gauge && (
        <Row
          label={
            <div className="sync-gauge" data-level={segments}>
              <div role="meter" className="sync-gauge-bar" aria-label={t('sync.folder-gauge-label')} aria-valuemin={0} aria-valuemax={4} aria-valuenow={segments}>
                {[1, 2, 3, 4].map((segment) => (
                  <span key={segment} className={segment <= segments ? 'on' : undefined} />
                ))}
              </div>
              {segments > 0 && <strong className="sync-gauge-word">{GAUGE_WORD[segments as 1 | 2 | 3 | 4]()}</strong>}
              <div className="pref-hint">{t('sync.folder-gauge-hint', { min: FOLDER_PASSPHRASE_MIN })}</div>
            </div>
          }
        />
      )}
    </>
  )
}

/** A reading that failed: the sentence, the code in small with its copy, and the way to try now. After too many in a row, the orange notice of S05 says what to do. */
function ReadingFailed({ status, ask }: { status: FolderView['status']; ask: Ask }) {
  const [copied, setCopied] = useState(false)
  const code = status.code ?? '?'
  const copy = async () => setCopied(await api().writeClipboardText(code))
  return (
    <>
      <Row label={<span className={status.stopped ? 'sync-attention' : 'sync-problem'} role="status">{t(status.stopped ? 'sync.folder-stopped' : 'sync.folder-failed')}</span>} />
      <Row label={<span className="pref-hint">{t('sync.folder-failed-code', { code })}</span>}>
        <button type="button" className="button" onClick={() => void copy()}>
          {copied ? t('sync.folder-failed-copied') : t('sync.folder-failed-copy')}
        </button>
      </Row>
      <Row label={status.stopped ? '' : <span className="muted">{t('sync.folder-failed-next')}</span>}>
        <button type="button" className="button" onClick={() => void ask({ kind: 'folder-read' })}>
          {t('sync.folder-failed-retry')}
        </button>
      </Row>
    </>
  )
}

/** The folder the person chose (the page names no path of its own: the system's dialog gives it) and the way to choose another. */
function FolderRow({ folder, ask, hint }: { folder: FolderView; ask: Ask; hint?: string }) {
  return (
    <Row
      label={
        <>
          {t('sync.folder-folder')}
          {hint !== undefined && <div className="pref-hint">{hint}</div>}
          <div className="pref-hint sync-folder-path">{folder.path === null ? t('sync.folder-none') : <bdi>{folder.path}</bdi>}</div>
        </>
      }
    >
      <button type="button" className="button" onClick={() => void ask({ kind: 'folder-choose' })}>
        {t('sync.folder-choose')}
      </button>
    </Row>
  )
}

/** Step 1 on the first device: the folder and the phrase, typed once. Then Lucium draws the code, which step 2 shows. */
function FirstDevice({ folder, ask, onCode, onJoin, message }: { folder: FolderView; ask: Ask; onCode: (code: string) => void; onJoin: () => void; message: string }) {
  const [passphrase, setPassphrase] = useState('')
  const ready = folder.path !== null && passphraseState(passphrase, passphrase).longEnough
  const next = async () => {
    if (!ready) return
    const sent = passphrase
    // The phrase does not stay in the page.
    setPassphrase('')
    const code = await ask({ kind: 'folder-code-new', passphrase: sent })
    if (code !== null) onCode(code)
  }
  return (
    <>
      <Row label={<span className="muted">{t('sync.folder-step-1')}</span>} />
      <Row label={<strong>{t('sync.folder-first-device')}</strong>} hint={t('sync.folder-have-code-lead')}>
        <button type="button" className="link-button" onClick={onJoin}>
          {t('sync.folder-have-code')}
        </button>
      </Row>
      <FolderRow folder={folder} ask={ask} hint={t('sync.folder-folder-hint')} />
      <PhraseField label={t('sync.folder-passphrase')} hint={t('sync.folder-phrase-once-hint')} value={passphrase} onChange={setPassphrase} onEnter={() => void next()} gauge />
      {message && <Row label={<span className="sync-problem" role="alert">{message}</span>} />}
      <Row label="">
        <button type="button" className="button" onClick={() => void ask({ kind: 'folder-enable', on: false })}>
          {t('sync.folder-cancel')}
        </button>
        <button type="button" className="button primary" disabled={!ready} onClick={() => void next()}>
          {t('sync.folder-continue')}
        </button>
      </Row>
    </>
  )
}

/**
 * The next device: the code pasted and the phrase of the first one, typed once. The folder is the one of this device, chosen here. A group begun before 1.1.26 has only one
 * of the two (the phrase for 1.1.22 to 1.1.24, the code for 1.1.25): the link under the code field says so, and then only what is typed is sent, by the request the engine
 * already knows for it. Nothing is weakened: the phrase is wiped at once, the refusal is the constant sentence of the engine.
 */
function JoinGroup({ folder, ask, onFirst, message }: { folder: FolderView; ask: Ask; onFirst: () => void; message: string }) {
  const [pasted, setPasted] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [older, setOlder] = useState(false)
  const recognised = isCodeText(pasted)
  // In an older group each one is optional but not both missing; a code that is typed must still be a code.
  const ready = folder.path !== null && (older ? (pasted.trim() === '' || recognised) && (recognised || passphrase !== '') : recognised && passphrase !== '')
  const join = () => {
    if (!ready) return
    const sent = { code: pasted, passphrase }
    // Neither stays in the page.
    setPasted('')
    setPassphrase('')
    if (older && !recognised) void ask({ kind: 'folder-passphrase', passphrase: sent.passphrase, confirmation: null })
    else void ask({ kind: 'folder-code-join', code: sent.code, passphrase: older && sent.passphrase === '' ? null : sent.passphrase })
  }
  return (
    <>
      <Row label={<strong>{t('sync.folder-join-title')}</strong>} hint={t('sync.folder-first-lead')}>
        <button type="button" className="link-button" onClick={onFirst}>
          {t('sync.folder-no-code')}
        </button>
      </Row>
      <FolderRow folder={folder} ask={ask} />
      <Row label={t('sync.folder-code-input')} hint={t('sync.folder-code-join-hint')} className="lock-form">
        <input className="field sync-code-field" type="text" data-folder="code" aria-label={t('sync.folder-code-input')} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={64} value={pasted} onChange={(e) => setPasted(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && join()} />
      </Row>
      {recognised && <Row label={<span className="sync-notice" role="status">{t('sync.folder-code-recognised')}</span>} />}
      <Row label={older ? <span className="pref-hint">{t('sync.folder-older-hint')}</span> : ''}>
        <button type="button" className="link-button" aria-pressed={older} onClick={() => setOlder(!older)}>
          {older ? t('sync.folder-older-back') : t('sync.folder-older')}
        </button>
      </Row>
      <PhraseField label={t('sync.folder-passphrase')} hint={t('sync.folder-phrase-same-hint')} value={passphrase} onChange={setPassphrase} onEnter={join} gauge={false} />
      {message && <Row label={<span className="sync-problem" role="alert">{message}</span>} />}
      <Row label="">
        <button type="button" className="button" onClick={() => void ask({ kind: 'folder-enable', on: false })}>
          {t('sync.folder-cancel')}
        </button>
        <button type="button" className="button primary" disabled={!ready} onClick={join}>
          {t('sync.folder-code-join-button')}
        </button>
      </Row>
    </>
  )
}

/** Step 2 on the first device: the code, big and copyable. It is the state of this component only: not stored, not written, not logged. */
function CodeSheet({ code, ask, onCode, onDone, message }: { code: string; ask: Ask; onCode: (code: string | null) => void; onDone: () => void; message: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => setCopied(await api().writeClipboardText(groupedCode(code, '-')))
  const rotate = async () => {
    const next = await ask({ kind: 'folder-code-rotate' })
    setCopied(false)
    if (next !== null) onCode(next)
  }
  return (
    <>
      <Row label={<span className="muted">{t('sync.folder-step-2')}</span>} />
      <Row label={t('sync.folder-code-title')} hint={t('sync.folder-code-next-hint')}>
        <button type="button" className="button" onClick={() => void copy()}>
          {copied ? t('sync.folder-code-copied') : t('sync.folder-code-copy')}
        </button>
      </Row>
      <Row label={<span className="sync-code-big" data-folder="code-shown">{groupedCode(code, ' ')}</span>} hint={copied ? t('sync.folder-code-pasted-hint') : undefined} />
      <Row label={<span className="muted">{t('sync.folder-code-shown-hint')}</span>} />
      <Row label={<span className="pref-hint">{t('sync.folder-code-rotate-hint')}</span>}>
        <button type="button" className="button" onClick={() => void rotate()}>
          {t('sync.folder-code-rotate')}
        </button>
      </Row>
      {message && <Row label={<span className="sync-problem" role="alert">{message}</span>} />}
      <Row label="">
        <button type="button" className="button primary" onClick={onDone}>
          {t('sync.folder-done')}
        </button>
      </Row>
    </>
  )
}

/** What is and is not synchronised, as lists (docs/synchronisation.md §33.2); nothing here is a promise the engine does not keep. */
function SyncedLists() {
  const list = (title: string, items: readonly string[]) => (
    <div className="sync-list">
      <strong>{title}</strong>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
  return (
    <>
      <Row label={list(t('sync.folder-synced-title'), [t('sync.folder-synced-spaces'), t('sync.folder-synced-pinned')])} />
      <Row label={list(t('sync.folder-never-title'), [t('sync.folder-never-cookies'), t('sync.folder-never-passwords'), t('sync.folder-never-other')])} />
      <Row label={<span className="muted">{t('sync.folder-how')}</span>} />
    </>
  )
}

export interface MacFolderSettingsProps {
  folder: FolderView
  ask: Ask
  /** The sentence of the last refusal of a request of the folder. */
  message?: string
  /** The settled conflicts the person asked to see; none: the sheet is closed. */
  conflicts?: readonly FolderConflict[]
  onConflictsClosed?: () => void
}

export function MacFolderSettings({ folder, ask, message = '', conflicts = [], onConflictsClosed = () => undefined }: MacFolderSettingsProps) {
  const { enabled, status } = folder
  const stuck = status.state === 'identity-unreadable' || status.state === 'clone' || status.state === 'too-many-files'
  // The code on the sheet of step 2: only while the person has not said « Terminé », and only while this device still holds it.
  const [code, setCode] = useState<string | null>(null)
  const [mode, setMode] = useState<'first' | 'join'>('first')
  useEffect(() => {
    if (!folder.hasCode) setCode(null)
  }, [folder.hasCode])
  const joining = enabled && (!folder.hasPassphrase || status.state === 'not-joined')
  const showCode = enabled && folder.hasCode && code !== null
  const addDevice = async () => {
    const got = await ask({ kind: 'folder-code-show' })
    if (got !== null) setCode(got)
  }
  const leave = async () => {
    setCode(null)
    await ask({ kind: 'folder-forget' })
    await ask({ kind: 'folder-enable', on: false })
  }
  return (
    <>
      <Group title={t('sync.folder-title')} more={[t('sync.folder-limits-visible'), t('sync.folder-limits-third-party')]}>
        <Check label={t('sync.folder-switch-label')} hint={t('sync.folder-switch-hint')} checked={enabled} onChange={(on) => void ask({ kind: 'folder-enable', on })} />
        {!enabled && <SyncedLists />}
        {showCode && <CodeSheet code={code} ask={ask} onCode={setCode} onDone={() => setCode(null)} message={message} />}
        {joining && !showCode && (mode === 'join' || status.state === 'not-joined') && <JoinGroup folder={folder} ask={ask} onFirst={() => setMode('first')} message={message} />}
        {joining && !showCode && mode === 'first' && status.state !== 'not-joined' && <FirstDevice folder={folder} ask={ask} onCode={setCode} onJoin={() => setMode('join')} message={message} />}
        {enabled && !showCode && (!joining || status.state === 'not-joined') && (
          <>
            {!joining && <FolderRow folder={folder} ask={ask} />}
            {status.state === 'failed' ? (
              <ReadingFailed key={status.code} status={status} ask={ask} />
            ) : (
              <Row label={<span className={status.state === 'ok' ? 'sync-notice' : stuck || status.state === 'not-joined' ? 'sync-problem' : 'muted'} role="status">{stateText(folder)}</span>} />
            )}
          </>
        )}
        {enabled && !joining && !showCode && (
          <>
            {folder.hasCode && (
              <Row label={t('sync.folder-add-device')} hint={t('sync.folder-add-device-hint')}>
                <button type="button" className="button" onClick={() => void addDevice()}>
                  {t('sync.folder-add-device-button')}
                </button>
              </Row>
            )}
            {!folder.hasCode && (
              <Row label={t('sync.folder-passphrase')} hint={t(folder.phraseKept ? 'sync.folder-passphrase-kept' : 'sync.folder-passphrase-held')}>
                <button type="button" className="button" onClick={() => void ask({ kind: 'folder-forget' })}>
                  {t('sync.folder-passphrase-forget')}
                </button>
              </Row>
            )}
            <Check label={t('sync.folder-keep-phrase')} hint={t('sync.folder-keep-phrase-hint')} checked={folder.keepPhrase} onChange={(on) => void ask({ kind: 'folder-keep-phrase', on })} />
            {folder.keepPhrase && !folder.phraseKept && <Row label={<span className="sync-problem" role="alert">{t('sync.folder-keep-phrase-failed')}</span>} />}
            {message && <Row label={<span className="sync-problem" role="alert">{message}</span>} />}
            {(status.state === 'identity-unreadable' || status.state === 'clone') && (
              <Row label={t('sync.folder-new-identity')} hint={t('sync.folder-new-identity-hint')}>
                <button type="button" className="button" onClick={() => void ask({ kind: 'folder-new-identity' })}>
                  {t('sync.folder-new-identity-button')}
                </button>
              </Row>
            )}
            {(folder.status.clockAhead ?? 0) > 0 && <Row label={<span role="status">{tp('sync.folder-clock-ahead', folder.status.clockAhead ?? 0)}</span>} />}
            {folder.lastConflicts !== null && (
              <Row label={<span role="status">{tp('sync.folder-conflicts', folder.lastConflicts.count, { date: when(folder.lastConflicts.at) })}</span>}>
                <button type="button" className="button" onClick={() => void ask({ kind: 'folder-conflicts' })}>
                  {t('sync.folder-conflicts-show')}
                </button>
              </Row>
            )}
            {conflicts.length > 0 && <SyncConflictSheet entries={conflicts} peerName={(entry) => (entry as FolderConflict).from} onClose={onConflictsClosed} onRestore={(_change, id) => void ask({ kind: 'folder-conflict-restore', id })} />}
            <SyncedLists />
            <Row label={t('sync.folder-leave')} hint={t('sync.folder-leave-hint')}>
              <button type="button" className="button" onClick={() => void leave()}>
                {t('sync.folder-leave-button')}
              </button>
            </Row>
          </>
        )}
      </Group>
      {enabled && !showCode && !joining && (status.state === 'ok' || status.files.length > 0) && (
        <Group title={t('sync.folder-macs-title')} footnote={folder.ownFile !== null ? t('sync.folder-own-file', { file: folder.ownFile }) : undefined}>
          {status.files.length === 0 && <Row label={<span className="muted">{t('sync.folder-macs-none')}</span>} />}
          {status.files.map((file) => (
            <FileRow key={file.id} file={file} />
          ))}
        </Group>
      )}
    </>
  )
}
