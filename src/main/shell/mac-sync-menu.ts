// Fichier › Importer et exporter › Exporter pour un autre Mac… and Aide › Fusionner depuis un fichier… (docs/synchronisation.md, « Entre deux Mac, par un fichier »): the dialogs around the rules of
// main/mac-sync-exchange.ts. By hand only: the person names where the file is written and which file is read; nothing here watches a folder, reads on a timer or opens a
// connection. A merge reaches the state as a patch of the synchronisation (`sync/apply`), never as `state/restore`, which would replace every space.

import { hostname } from 'node:os'
import { join } from 'node:path'
import { app, dialog } from 'electron'
import { getLanguage, t, tp } from '@shared/i18n'
import { restoreRefusal } from '@shared/lock'
import { backUpBeforeRestore } from '../persist'
import { getLockService } from '../lock-service'
import { MAC_SYNC_PASSPHRASE_MIN, MacSyncError } from '../mac-sync-file'
import { MacSyncLedger, mergeFromMacFile, writeForAnotherMac, type MacSyncPorts, type MacSyncRefusal, type MergeSummary } from '../mac-sync-exchange'
import { BaseStore } from '../sync/bases'
import { MarkStore } from '../sync/mark-store'
import { deviceNameOf } from '../sync/sync-wiring'
import type { Browser } from './browser'
import { noteExport } from './file-library'
import type { FocusedWindow } from './menu-actions'

/** The sentence for a refusal of the gestures (never the passphrase, never the content of a file). `detail` is what the system or the lock said, already worded. */
export function macSyncRefusalMessage(kind: MacSyncRefusal, detail?: string): string {
  switch (kind) {
    case 'weak-passphrase':
      return t('mac-sync.la-phrase-doit-faire-au-moins-min-caracteres', { min: MAC_SYNC_PASSPHRASE_MIN })
    case 'not-a-mac-file':
      return t('mac-sync.ce-fichier-n-est-pas-un-fichier-pour-un-autre-mac')
    case 'is-an-export':
      return t('mac-sync.ce-fichier-est-une-exportation-des-donnees')
    case 'unsupported':
      return t('mac-sync.ce-fichier-vient-d-une-version-que-celle-ci-ne-sait-pas-lire')
    case 'too-costly':
      return t('mac-sync.ce-fichier-demande-un-calcul-de-cle-trop-couteux')
    case 'wrong-passphrase':
    case 'too-many-tries':
      return t('mac-sync.phrase-incorrecte-trop-d-essais')
    case 'tampered':
      return t('mac-sync.ce-fichier-a-ete-modifie-ou-abime')
    case 'too-large':
    case 'too-deep':
      return t('mac-sync.ce-fichier-est-trop-gros-ou-trop-complexe')
    case 'invalid-content':
      return t('mac-sync.le-contenu-de-ce-fichier-n-est-pas-valide')
    case 'stale-sequence':
      return t('mac-sync.ce-fichier-n-est-pas-plus-recent-que-le-dernier-fusionne')
    case 'own-file':
      return t('mac-sync.ce-fichier-a-ete-ecrit-par-ce-mac')
    case 'no-common-category':
      return t('mac-sync.ce-fichier-ne-contient-ni-espaces-ni-onglets-a-fusionner')
    case 'app-locked':
      return t('mac-sync.deverrouillez-lucium-d-abord')
    case 'unreadable':
      return t('mac-sync.le-fichier-n-a-pas-pu-etre-lu', { detail: detail ?? '' })
    case 'refused':
      return `${detail ?? ''}\n\n${t('mac-sync.rien-n-a-ete-fusionne')}`
    case 'backup-failed':
      return `${t('export-file.copie-avant-restauration-impossible', { detail: detail ?? '' })}\n\n${t('mac-sync.rien-n-a-ete-fusionne')}`
    case 'incomplete':
      return t('mac-sync.fusion-faite-suivi-non-enregistre')
  }
}

/** What the person is told before a merge: what the file holds, what is kept, what is taken away, and that a copy is made first. */
export function mergeSummaryText(summary: MergeSummary, language = getLanguage()): string {
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(summary.writtenAt))
  return [
    t('mac-sync.le-fichier-ecrit-le-date-contient', { date, spaces: tp('arc-summary.spaces', summary.spaces), tabs: tp('arc-summary.tabs', summary.tabs) }),
    summary.conflicts > 0 ? tp('mac-sync.conflits', summary.conflicts) : t('mac-sync.aucun-conflit'),
    ...(summary.removed > 0 ? [tp('mac-sync.suppressions', summary.removed)] : []),
    t('mac-sync.une-copie-de-vos-donnees-est-faite-avant')
  ].join('\n\n')
}

/** The pieces of this Mac the two gestures use, made from the focused window. The state is the one of every normal window, as an export of the data reads it. */
export function macSyncPorts({ browser, store }: Pick<FocusedWindow, 'browser' | 'store'>): MacSyncPorts {
  const userData = app.getPath('userData')
  const lock = getLockService()
  return {
    host: {
      state: () => store.root().get(),
      apply: (patch) => browser.dispatch({ type: 'sync/apply', patch }),
      isSpaceLocked: (spaceId) => lock?.isSpaceLocked(spaceId) ?? false,
      isAppLocked: () => lock?.isAppLocked() ?? false
    },
    ledger: new MacSyncLedger(join(userData, 'mac-sync.json')),
    marks: new MarkStore(join(userData, 'mac-sync-marks.json')),
    bases: new BaseStore(userData),
    deviceName: () => deviceNameOf(hostname()),
    now: () => Date.now(),
    lockedSpaces: () => lock?.lockedSpaces() ?? [],
    backUpState: () => backUpBeforeRestore(() => store.flush(), join(userData, 'state.json'))
  }
}

/** The phrase that seals the file: asked twice in the window's panel, null when the person gives up. */
async function chooseSealPhrase(browser: Browser): Promise<string | null> {
  let problem: string | null = null
  for (;;) {
    const first = await browser.askPassphrase(t('mac-sync.phrase-secrete'), t('mac-sync.choisissez-la-phrase-qui-chiffrera-le-fichier'), problem, false, MAC_SYNC_PASSPHRASE_MIN)
    if (first === null) return null
    if ([...first.normalize('NFKC')].length < MAC_SYNC_PASSPHRASE_MIN) {
      problem = t('mac-sync.la-phrase-doit-faire-au-moins-min-caracteres', { min: MAC_SYNC_PASSPHRASE_MIN })
      continue
    }
    const again = await browser.askPassphrase(t('mac-sync.phrase-secrete'), t('space-transfer.saisissez-la-une-seconde-fois-pour-la-confirmer'), null, false, MAC_SYNC_PASSPHRASE_MIN)
    if (again === null) return null
    if (again === first) return first
    problem = t('passwords-panel.les-deux-phrases-ne-sont-pas-identiques')
  }
}

const day = (when: Date): string => when.toISOString().slice(0, 10)

/** Fichier › Importer et exporter › Exporter pour un autre Mac… : the passphrase twice, then where the file is written. Nothing is read or written before the person has chosen both. */
export async function exportForAnotherMacFromMenu(target: FocusedWindow): Promise<void> {
  const { win, browser } = target
  if (browser.isPrivate()) {
    dialog.showErrorBox(t('mac-sync.exportation-impossible'), t('mac-sync.indisponible-en-fenetre-privee'))
    return
  }
  const passphrase = await chooseSealPhrase(browser)
  if (passphrase === null) return
  const saved = await dialog.showSaveDialog(win, {
    title: t('mac-sync.exporter-pour-un-autre-mac'),
    message: t('mac-sync.le-fichier-garde-vos-espaces-dossiers-onglets-et-favoris'),
    defaultPath: join(app.getPath('desktop'), `lucium-${day(new Date())}.lucium-mac.json`),
    filters: [{ name: 'JSON', extensions: ['json'] }]
  })
  if (saved.canceled || !saved.filePath) return
  try {
    const written = await writeForAnotherMac(macSyncPorts(target), saved.filePath, passphrase)
    if (!written.ok) {
      dialog.showErrorBox(t('mac-sync.exportation-impossible'), macSyncRefusalMessage(written.kind, written.detail))
      return
    }
    noteExport(saved.filePath)
    browser.showToast(t('mac-sync.fichier-ecrit-dans-path', { path: saved.filePath, spaces: tp('arc-summary.spaces', written.spaces), tabs: tp('arc-summary.tabs', written.tabs) }))
  } catch (error) {
    // The cause only, never the request: the phrase is in no line this logs.
    console.error('[mac-sync] the file for another Mac could not be written:', error instanceof MacSyncError ? error.kind : error instanceof Error ? error.name : typeof error)
    dialog.showErrorBox(t('mac-sync.exportation-impossible'), error instanceof MacSyncError ? macSyncRefusalMessage(error.kind) : t('ipc.exportation-echouee', { detail: String((error as Error).message ?? error) }))
  }
}

/**
 * Fichier › Importer et exporter › Fusionner depuis un fichier… : refused in a private window, with a space locked or the application locked (as « Restaurer les données… » is); then the file, its
 * passphrase (five tries), the summary and the question; only after « Fusionner » is the state copied and the patch written.
 */
export async function mergeFromMacFileFromMenu(target: FocusedWindow): Promise<void> {
  const { win, browser } = target
  if (browser.isPrivate()) {
    dialog.showErrorBox(t('mac-sync.fusion-impossible'), t('mac-sync.indisponible-en-fenetre-privee'))
    return
  }
  const ports = macSyncPorts(target)
  // Said before a file is asked for: a refusal costs nothing.
  const locked = restoreRefusal(ports.lockedSpaces())
  if (ports.host.isAppLocked() || locked !== null) {
    dialog.showErrorBox(t('mac-sync.fusion-impossible'), macSyncRefusalMessage(locked !== null ? 'refused' : 'app-locked', locked ?? undefined))
    return
  }
  const picked = await dialog.showOpenDialog(win, {
    title: t('mac-sync.fusionner-depuis-un-fichier'),
    message: t('mac-sync.choisissez-un-fichier-ecrit-par-exporter-pour-un-autre-mac'),
    defaultPath: app.getPath('downloads'),
    properties: ['openFile']
  })
  const [path] = picked.filePaths
  if (picked.canceled || !path) return
  try {
    const merged = await mergeFromMacFile(ports, path, {
      askPassphrase: (wrongBefore, triesLeft) =>
        browser.askPassphrase(t('mac-sync.fichier-d-un-autre-mac'), t('mac-sync.saisissez-la-phrase-choisie-quand-ce-fichier-a-ete-ecrit'), wrongBefore ? tp('mac-sync.phrase-incorrecte', triesLeft) : null),
      confirm: async (summary) => {
        const answer = await dialog.showMessageBox(win, {
          type: 'warning',
          message: t('mac-sync.fusionner-avec-les-donnees-de-name', { name: summary.macName }),
          detail: mergeSummaryText(summary),
          // Its own Cancel: the English wording of `menu.annuler` is the Edit menu's “Undo”.
          buttons: [t('mac-sync.fusionner'), t('menu-actions.annuler')],
          defaultId: 1,
          cancelId: 1
        })
        return answer.response === 0
      }
    })
    if (merged.ok) browser.showToast(merged.applied ? t('mac-sync.fusion-terminee-avec-name', { name: merged.macName }) : t('mac-sync.rien-a-changer-name', { name: merged.macName }))
    else if (merged.kind !== 'cancelled') dialog.showErrorBox(t('mac-sync.fusion-impossible'), macSyncRefusalMessage(merged.kind, merged.detail))
  } catch (error) {
    console.error('[mac-sync] the merge failed:', error instanceof Error ? error.name : typeof error)
    dialog.showErrorBox(t('mac-sync.fusion-impossible'), String((error as Error).message ?? error))
  }
}
