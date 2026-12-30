// What the user must be told about the files the application keeps: one that could not be read (and was set aside, or could not even be),
// and a save that fails. The store and the history report here; the window shows a dialog (shell/announce-persistence.ts) as soon as one
// is open. Nothing imports Electron, so the texts can be tested.

import { t } from '@shared/i18n'
import { copyWhen } from '@shared/session-backups'
import { settingsPath } from '@shared/settings-path'

export type PersistenceNotice =
  /** The file was unreadable: it was moved to `backup`, and the application started from nothing. */
  | { kind: 'set-aside'; file: string; backup: string; reason: string }
  /** The file was written by a more recent version of the application: it was moved to `backup` untouched, and this version started from nothing. */
  | { kind: 'newer-version'; file: string; backup: string; reason: string }
  /**
   * The file was written by a more recent version of the application and this one read it: a copy was made at `copy` before anything is written.
   * `writer` is that version and `running` this one.
   */
  | { kind: 'older-version'; file: string; copy: string; writer: string; running: string }
  /** The same, but the copy could not be made: nothing is written over the file in this run. */
  | { kind: 'older-version-kept'; file: string; writer: string; running: string; reason: string }
  /** The user comes back from an older version: `copy` is the state the newer version had left, kept on the way down. */
  | { kind: 'copy-to-resume'; file: string; copy: string }
  /** The file was unreadable and could not be moved either: the application started from nothing and writes nothing over it for now. */
  | { kind: 'kept-in-place'; file: string; reason: string; moveError: string }
  /** The system refused to read the file: it stays where it is, and nothing is written over it in this run. */
  | { kind: 'unreadable'; file: string; reason: string }
  /** The copy of the profile asked for before an update was not made. */
  | { kind: 'update-copy-skipped'; reason: string }
  /** The file cannot be written: the data stays in memory and the write is tried again. */
  | { kind: 'save-failed'; file: string; reason: string }
  /** A copy of the session cannot be written (see session-backups.ts): the copies stop being kept until it works again; nothing else is affected. */
  | { kind: 'backup-failed'; reason: string }
  /**
   * The lock was on and its file is gone or cannot be read: the lock was switched off (lock-service.ts), which leaves the spaces open to whoever
   * sits at the machine. `reason` is the sentence that says so. A box the user closes, not a toast that passes while nobody looks.
   */
  | { kind: 'lock-off'; reason: string }
  /** The state was not read and something had been exchanged with other devices: that memory is forgotten, so that nothing is removed there (sync/state-guard.ts). */
  | { kind: 'sync-restarted'; folder: boolean }
  /** The same, but the memory could not be forgotten: the synchronisation is switched off. */
  | { kind: 'sync-off' }

type Listener = (notice: PersistenceNotice) => void

/** Notices nobody was listening for yet (the load happens before the first window): shown when one listens. A bound, not a feature. */
const PENDING_MAX = 20
const pending: PersistenceNotice[] = []
const listeners = new Set<Listener>()

export function reportPersistenceNotice(notice: PersistenceNotice): void {
  if (listeners.size === 0) {
    pending.push(notice)
    if (pending.length > PENDING_MAX) pending.shift()
    return
  }
  for (const listener of listeners) listener(notice)
}

/** Calls `listener` for the notices waiting and for every one reported from now on. Answers the function that stops it. */
export function onPersistenceNotice(listener: Listener): () => void {
  listeners.add(listener)
  for (const notice of pending.splice(0)) listener(notice)
  return () => listeners.delete(listener)
}

/** The notices still waiting for a listener, emptied (for tests and for a window that wants them all at once). */
export const takePersistenceNotices = (): PersistenceNotice[] => pending.splice(0)

// The copy made when a more recent version's state was read (`older-version`), for the sheet « Ces données viennent de Lucium {version} »: the window never
// names it, it asks the main process to show it (`revealNewerDataCopy`).
let newerDataCopy: string | null = null

/** Notes the copy that the sheet of a more recent version's data stands for. */
export function rememberNewerDataCopy(copy: string): void {
  newerDataCopy = copy
}

/**
 * « Afficher la copie » of that sheet: shows the copy noted above, and only while the sheet is the panel on screen (`shown`), so that a window that has no such
 * sheet cannot make the main process open a file manager. Nothing the window sends is read. False when nothing was shown.
 */
export function revealNewerDataCopy(shown: boolean, reveal: (path: string) => void): boolean {
  if (!shown || newerDataCopy === null) return false
  reveal(newerDataCopy)
  return true
}

// `history.json` is the history of the default profile and `history-<id>.json` that of another profile: only that one is concerned.
// Each sort of data has its own whole sentences: nothing is put inside a sentence that changes its grammar.
type DataSort = 'history' | 'profileHistory' | 'state'
const sortOf = (file: string): DataSort => (file === 'history.json' ? 'history' : file.startsWith('history') ? 'profileHistory' : 'state')
const unreadableTitle = (file: string): string => {
  switch (sortOf(file)) {
    case 'history':
      return t('persistence-notices.impossible-de-lire-historique')
    case 'profileHistory':
      return t('persistence-notices.impossible-de-lire-historique-profil')
    case 'state':
      return t('persistence-notices.impossible-de-lire-espaces')
  }
}
// The code only ever joins whole paragraphs: the catalogues hold no line break.
const paragraphs = (...texts: string[]): string => texts.join('\n\n')

/**
 * The dialog that says it. `newestCopy` is when the newest automatic copy of the session was made (see session-backups.ts), if there is one: when the state
 * itself could not be read, the user is told where to get their spaces and tabs back from instead of being left with the file set aside.
 */
export function noticeDialog(notice: PersistenceNotice, newestCopy: number | null = null, now = Date.now()): { message: string; detail: string } {
  if (notice.kind === 'backup-failed') {
    return { message: t('persistence-notices.copies-automatiques-impossibles'), detail: t('persistence-notices.copies-impossibles-detail', { reason: notice.reason }) }
  }
  if (notice.kind === 'lock-off') {
    return { message: t('persistence-notices.le-verrouillage-est-desactive'), detail: paragraphs(notice.reason, t('persistence-notices.vos-espaces-ne-sont-plus-proteges', { settingsPath: settingsPath('lock') })) }
  }
  if (notice.kind === 'sync-restarted') {
    const body = [t('persistence-notices.synchro-reprise-detail')]
    if (notice.folder) body.push(t('persistence-notices.synchro-reprise-dossier'))
    return { message: t('persistence-notices.synchro-reprise'), detail: paragraphs(...body) }
  }
  if (notice.kind === 'sync-off') return { message: t('persistence-notices.synchro-coupee'), detail: t('persistence-notices.synchro-coupee-detail') }
  switch (notice.kind) {
    case 'set-aside': {
      const values = { file: notice.file, reason: notice.reason, backup: notice.backup }
      const body =
        sortOf(notice.file) === 'state'
          ? [t('persistence-notices.mis-de-cote-espaces', values), t('persistence-notices.reparer-espaces')]
          : [t('persistence-notices.mis-de-cote-historique', values), t('persistence-notices.reparer-historique')]
      if (newestCopy !== null && sortOf(notice.file) === 'state') body.push(t('persistence-notices.des-copies-automatiques-de-vos-espaces-et-onglets', { when: copyWhen(newestCopy, now) }))
      return { message: unreadableTitle(notice.file), detail: paragraphs(...body) }
    }
    case 'newer-version': {
      const values = { file: notice.file, reason: notice.reason, backup: notice.backup }
      const sort = sortOf(notice.file)
      const written =
        sort === 'history'
          ? t('persistence-notices.version-plus-recente-historique', values)
          : sort === 'profileHistory'
            ? t('persistence-notices.version-plus-recente-historique-profil', values)
            : t('persistence-notices.version-plus-recente-espaces', values)
      return { message: t('persistence-notices.donnees-d-une-version-plus-recente-d-lucium'), detail: paragraphs(written, t('persistence-notices.retrouver-les-donnees')) }
    }
    case 'older-version':
      return {
        message: t('persistence-notices.lucium-running-est-plus-ancien-que-la-version', { running: notice.running }),
        detail: paragraphs(
          t('persistence-notices.vos-donnees-ont-ete-enregistrees-par-lucium-writer', { writer: notice.writer, running: notice.running, copy: notice.copy }),
          t('persistence-notices.cette-version-peut-ne-pas-connaitre', { writer: notice.writer })
        )
      }
    case 'older-version-kept':
      return {
        message: t('persistence-notices.lucium-running-est-plus-ancien-que-la-version', { running: notice.running }),
        detail: paragraphs(
          t('persistence-notices.vos-donnees-ont-ete-enregistrees-par-lucium-writer-sans-copie', { writer: notice.writer, running: notice.running, reason: notice.reason }),
          t('persistence-notices.pour-ne-rien-perdre-cette-version-n-ecrit-rien', { file: notice.file, writer: notice.writer })
        )
      }
    case 'copy-to-resume':
      return {
        message: t('persistence-notices.une-copie-de-vos-donnees-peut-etre-reprise'),
        detail: paragraphs(t('persistence-notices.avant-votre-retour-a-une-version-plus-ancienne', { copy: notice.copy }), t('persistence-notices.pour-reprendre-cette-copie'))
      }
    case 'update-copy-skipped':
      return { message: t('persistence-notices.copie-avant-mise-a-jour-sautee'), detail: t('persistence-notices.copie-avant-mise-a-jour-sautee-detail', { reason: notice.reason }) }
    case 'unreadable':
      return { message: unreadableTitle(notice.file), detail: t('persistence-notices.lecture-refusee', { file: notice.file, reason: notice.reason }) }
    case 'kept-in-place': {
      const values = { file: notice.file, reason: notice.reason, moveError: notice.moveError }
      return {
        message: unreadableTitle(notice.file),
        detail: sortOf(notice.file) === 'state' ? t('persistence-notices.laisse-en-place-espaces', values) : t('persistence-notices.laisse-en-place-historique', values)
      }
    }
    case 'save-failed':
      return {
        message: t('browser.enregistrement-impossible'),
        detail: t('persistence-notices.lucium-n-arrive-pas-a-ecrire-file-reason-vos', { file: notice.file, reason: notice.reason })
      }
  }
}
