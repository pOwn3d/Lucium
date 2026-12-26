// Rows of a category that « Pour commencer » draws again (`mirror`): each is one component, drawn in both places, so that the two never differ. The
// presets (PresetSettings.tsx) are such rows: the level of protection, the launch and the links of other applications here, the sleep in TabsSettings.tsx.

import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { PRESETS } from '@shared/settings-presets'
import { PresetRow } from './PresetSettings'
import { type DrawsRows } from './settings-parts'

type PaneProps = { snapshot: UiSnapshot; update: (patch: Partial<Settings>) => void }

/**
 * « Niveau de protection »: Standard, Renforcée or Stricte, in Vie privée et sécurité › Protection and again on « Pour commencer » (`mirror`). No
 * setting tells its levels apart (every one blocks the ads): the row carries a search id. Three of the switches it writes stand under it (the cookie
 * banners, the tracking parameters, the fingerprint: shared/settings-placement.ts), the others wait in « Plus de réglages ».
 */
export function ProtectionLevelRow({ snapshot, update, mirror }: PaneProps & { mirror?: boolean }) {
  return <PresetRow preset={PRESETS.protection.id} settings={snapshot.state.settings} update={update} mirror={mirror} />
}

/** « Quand vous ouvrez Lucium », in Onglets et fenêtres › Au lancement and again on « Pour commencer »: the row of the windows of the last session. */
export function LaunchRow({ snapshot, update, mirror }: PaneProps & { mirror?: boolean }) {
  return <PresetRow preset={PRESETS.lancement.id} settings={snapshot.state.settings} update={update} mirror={mirror} />
}
;(LaunchRow as DrawsRows).rows = ['restoreWindows']

/** « Liens venus d’autres applications », in Navigation › Liens and again on « Pour commencer »: the row of the links of other applications. */
export function LinksPresetRow({ snapshot, update, mirror }: PaneProps & { mirror?: boolean }) {
  return <PresetRow preset={PRESETS.liens.id} settings={snapshot.state.settings} update={update} mirror={mirror} />
}
;(LinksPresetRow as DrawsRows).rows = ['externalLinksInLittleArc']
