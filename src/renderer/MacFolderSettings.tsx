// Settings › Synchronisation, the part between the Macs of one person (docs/synchronisation.md §19): the switch, the folder, the passphrase, the state of the folder
// and the Macs read in it, with what is written there and what never is. The folder itself lives in the main process (src/main/sync/mac-folder.ts): this part draws
// the view it is given and asks. The passphrase typed here goes with one request and is wiped from the page at once; it is not logged, stored or shown again.
// The pairing code (§33.5) is drawn by the main process: the page shows it only while the person asked for it, keeps it in this component's state and nowhere else (no
// storage, no address, no log), and wipes the field where one is pasted as soon as it is sent.

import { useEffect, useState } from 'react'
import { getLanguage, t, tp } from '@shared/i18n'
import { PASSPHRASE_MAX_LENGTH } from '@shared/ipc'
import type { FolderFileReport, FolderView, SyncRequest } from '@shared/sync-ipc'
import { passphraseProblem } from '@shared/ui-logic'
import { api } from './api'
import { Check, Group, Row } from './settings-parts'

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
    case 'ok': return t('sync.folder-ok', { date: when(status.at ?? 0) })
  }
}

const FILE_STATE: Record<FolderFileReport['state'], () => string> = {
  read: () => t('sync.folder-file-read'),
  'not-downloaded': () => t('sync.folder-file-not-downloaded'),
  'old-version': () => t('sync.folder-file-old'),
  'wrong-passphrase': () => t('sync.folder-file-wrong-passphrase'),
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

/** The phrase of the group, typed once to join and twice to start a group. */
function Passphrase({ ask }: { ask: Ask }) {
  const [starting, setStarting] = useState(false)
  const [passphrase, setPassphrase] = useState('')
  const [again, setAgain] = useState('')
  const [problem, setProblem] = useState('')
  const give = () => {
    const kind = passphraseProblem(passphrase, starting ? again : passphrase, FOLDER_PASSPHRASE_MIN)
    if (kind !== null) return setProblem(kind === 'short' ? t('mac-sync.la-phrase-doit-faire-au-moins-min-caracteres', { min: FOLDER_PASSPHRASE_MIN }) : t('passwords-panel.les-deux-phrases-ne-sont-pas-identiques'))
    setProblem('')
    void ask({ kind: 'folder-passphrase', passphrase, confirmation: starting ? again : null })
    // The phrase does not stay in the page.
    setPassphrase('')
    setAgain('')
  }

  return (
    <>
      <Check label={t('sync.folder-first-label')} hint={t('sync.folder-first-hint')} checked={starting} onChange={setStarting} />
      <Row label={t('sync.folder-passphrase')} hint={t('sync.folder-passphrase-hint', { min: FOLDER_PASSPHRASE_MIN })} className="lock-form">
        <input className="field" type="password" data-folder="passphrase" aria-label={t('sync.folder-passphrase')} autoComplete="off" spellCheck={false} maxLength={PASSPHRASE_MAX_LENGTH} value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
        {starting && <input className="field" type="password" data-folder="confirmation" aria-label={t('sync.folder-passphrase-again')} autoComplete="off" spellCheck={false} maxLength={PASSPHRASE_MAX_LENGTH} value={again} onChange={(e) => setAgain(e.target.value)} />}
        <button type="button" className="button" disabled={passphrase === ''} onClick={give}>
          {t('sync.folder-passphrase-use')}
        </button>
      </Row>
      {problem && <Row label={<span className="sync-problem" role="alert">{problem}</span>} />}
    </>
  )
}

/** The code of the group: drawn on the first device and shown there, pasted on the others. The code on the sheet is the state of this component only. */
function GroupCode({ folder, ask }: { folder: FolderView; ask: Ask }) {
  const [code, setCode] = useState<string | null>(null)
  const [pasted, setPasted] = useState('')
  const [copied, setCopied] = useState(false)
  // The code is forgotten by the main process at the lock and at the quit: the sheet goes with it.
  useEffect(() => {
    if (!folder.hasCode) setCode(null)
  }, [folder.hasCode])
  const fetchCode = async (request: SyncRequest) => {
    const got = await ask(request)
    setCopied(false)
    if (got !== null) setCode(got)
  }
  const join = () => {
    void ask({ kind: 'folder-code-join', code: pasted })
    // The code does not stay in the page.
    setPasted('')
  }
  const copy = async () => {
    if (code !== null) setCopied(await api().writeClipboardText(code))
  }
  const needsCode = !folder.hasPassphrase || folder.status.state === 'not-joined' || folder.status.files.some((file) => file.state === 'wrong-passphrase')
  return (
    <>
      {folder.path !== null && !folder.hasPassphrase && (
        <Row label={t('sync.folder-code-new')} hint={t('sync.folder-code-new-hint')}>
          <button type="button" className="button" onClick={() => void fetchCode({ kind: 'folder-code-new' })}>
            {t('sync.folder-code-new')}
          </button>
        </Row>
      )}
      {folder.path !== null && needsCode && (
        <Row label={t('sync.folder-code-join-label')} hint={t('sync.folder-code-join-hint')} className="lock-form">
          <input className="field" type="password" data-folder="code" aria-label={t('sync.folder-code-input')} autoComplete="off" spellCheck={false} maxLength={64} value={pasted} onChange={(e) => setPasted(e.target.value)} />
          <button type="button" className="button" disabled={pasted.trim() === ''} onClick={join}>
            {t('sync.folder-code-join-button')}
          </button>
        </Row>
      )}
      {folder.hasCode && (
        <Row label={t('sync.folder-code-title')} hint={t('sync.folder-code-held')}>
          <button type="button" className="button" onClick={() => (code === null ? void fetchCode({ kind: 'folder-code-show' }) : setCode(null))}>
            {code === null ? t('sync.folder-code-show') : t('sync.folder-code-hide')}
          </button>
          <button type="button" className="button" onClick={() => void fetchCode({ kind: 'folder-code-rotate' })}>
            {t('sync.folder-code-rotate')}
          </button>
        </Row>
      )}
      {folder.hasCode && code === null && <Row label={<span className="muted">{t('sync.folder-code-rotate-hint')}</span>} />}
      {code !== null && (
        <Row label={<span className="sync-code" data-folder="code-shown">{code}</span>} hint={t('sync.folder-code-shown-hint')}>
          <button type="button" className="button" onClick={() => void copy()}>
            {copied ? t('sync.folder-code-copied') : t('sync.folder-code-copy')}
          </button>
        </Row>
      )}
      {!folder.hasPassphrase && <Row label={<span className="muted">{t('sync.folder-code-or-phrase')}</span>} />}
    </>
  )
}

export function MacFolderSettings({ folder, ask }: { folder: FolderView; ask: Ask }) {
  const { enabled, status } = folder
  const stuck = status.state === 'identity-unreadable' || status.state === 'clone' || status.state === 'too-many-files'
  return (
    <>
      <Group title={t('sync.folder-title')} footnote={t('sync.folder-disclosure')} more={[t('sync.folder-limits-visible'), t('sync.folder-limits-third-party')]}>
        <Check label={t('sync.folder-switch-label')} hint={t('sync.folder-switch-hint')} checked={enabled} onChange={(on) => void ask({ kind: 'folder-enable', on })} />
        {enabled && (
          <Row
            label={
              <>
                {t('sync.folder-folder')}
                <div className="pref-hint sync-folder-path">{folder.path === null ? t('sync.folder-none') : <bdi>{folder.path}</bdi>}</div>
              </>
            }
          >
            <button type="button" className="button" onClick={() => void ask({ kind: 'folder-choose' })}>
              {t('sync.folder-choose')}
            </button>
          </Row>
        )}
        {enabled && <Row label={<span className={status.state === 'ok' ? 'sync-notice' : stuck ? 'sync-problem' : 'muted'} role="status">{stateText(folder)}</span>} />}
        {enabled && <GroupCode folder={folder} ask={ask} />}
        {enabled && folder.path !== null && (!folder.hasPassphrase || status.state === 'not-joined') && <Passphrase ask={ask} />}
        {enabled && folder.hasPassphrase && !folder.hasCode && (
          <Row label={t('sync.folder-passphrase')} hint={t('sync.folder-passphrase-held')}>
            <button type="button" className="button" onClick={() => void ask({ kind: 'folder-forget' })}>
              {t('sync.folder-passphrase-forget')}
            </button>
          </Row>
        )}
        {enabled && (status.state === 'identity-unreadable' || status.state === 'clone') && (
          <Row label={t('sync.folder-new-identity')} hint={t('sync.folder-new-identity-hint')}>
            <button type="button" className="button" onClick={() => void ask({ kind: 'folder-new-identity' })}>
              {t('sync.folder-new-identity-button')}
            </button>
          </Row>
        )}
        {enabled && folder.lastConflicts !== null && <Row label={<span role="status">{tp('sync.folder-conflicts', folder.lastConflicts.count, { date: when(folder.lastConflicts.at) })}</span>} />}
      </Group>
      {enabled && (status.state === 'ok' || status.files.length > 0) && (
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
