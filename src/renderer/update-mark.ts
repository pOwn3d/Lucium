// The mark of a version that waits, on the button of the sidebar: the notice fades and gives up, this stays until that version runs.

import type { UiSnapshot } from '@shared/ipc'
import { t } from '@shared/i18n'

/** The waiting version and the words for it; null when nothing waits, and in a private window. */
export function versionWaiting(snapshot: Pick<UiSnapshot, 'state' | 'private'>): { said: string } | null {
  const version = snapshot.state.settings.updateNotices?.waiting
  return version && !snapshot.private ? { said: t('auto-update.lucium-version-est-disponible', { version }) } : null
}
