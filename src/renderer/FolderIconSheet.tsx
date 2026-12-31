// « Icône… » of a folder's menu (shared/ipc.ts, panel `foldericon`): the picker with its symbols and its emoji, and the colour of the folder (planche
// A11). Kept at « Enregistrer » (`folder/icon`, `folder/look`), « Icône de dossier par défaut » gives the folder drawing back, Escape and « Annuler »
// leave the folder as it was. The state checks the values again.

import { useState } from 'react'
import { t } from '@shared/i18n'
import type { SpaceIconKind } from '@shared/model'
import { emojiOnlyChoice, type SpaceIconChoice } from '@shared/space-icon'
import { api, useSnapshot } from './api'
import { FolderColorSwatches } from './IconDrawings'
import { IconPicker } from './IconPicker'
import { FolderGlyph, Sheet, useSpaceHue } from './templates'

export function FolderIconSheet({ folderId }: { folderId: string }) {
  const snapshot = useSnapshot()
  const hue = useSpaceHue()
  const act = api()
  // What is picked and not saved yet; null until something is picked (the folder's own is then what shows).
  const [picked, setPicked] = useState<SpaceIconChoice | null>(null)
  const [color, setColor] = useState<string | null>(null)
  const [tab, setTab] = useState<SpaceIconKind>('symbol')
  const folder = snapshot?.state.folders.find((each) => each.id === folderId)
  if (!folder) return null

  // The symbols are the first tab, unless the folder wears an emoji.
  const own: SpaceIconChoice = folder.icon !== undefined ? emojiOnlyChoice(folder.icon) : { ...emojiOnlyChoice(''), kind: 'symbol', ...(folder.symbol ? { symbol: folder.symbol } : {}) }
  const shown = picked ?? own
  const emoji = picked?.kind === 'emoji' && picked.emoji !== '' && picked.emoji !== folder.icon ? picked.emoji : null
  const symbol = picked?.kind === 'symbol' && picked.symbol && picked.symbol !== folder.symbol ? picked.symbol : null
  const tint = color !== null && color !== folder.color ? color : null
  const save = () => {
    if (emoji !== null) void act.dispatch({ type: 'folder/icon', id: folder.id, icon: emoji })
    if (symbol !== null || tint !== null) void act.dispatch({ type: 'folder/look', id: folder.id, ...(symbol !== null ? { symbol } : {}), ...(tint !== null ? { color: tint } : {}) })
    act.closeOverlay()
  }

  return (
    <Sheet
      title={t('folder-icon.icone-du-dossier')}
      context={folder.name}
      glyph={<FolderGlyph />}
      hue={hue}
      onCancel={() => act.closeOverlay()}
      primary={{ label: t('templates.enregistrer'), disabled: emoji === null && symbol === null && tint === null }}
      onSubmit={save}
      footStart={
        folder.icon !== undefined || folder.symbol !== undefined || folder.color !== undefined ? (
          <button
            type="button"
            className="tk-btn quiet"
            onClick={() => {
              void act.dispatch({ type: 'folder/icon', id: folder.id, icon: null })
              if (folder.color !== undefined) void act.dispatch({ type: 'folder/look', id: folder.id, color: null })
              act.closeOverlay()
            }}
          >
            {t('folder-icon.icone-par-defaut')}
          </button>
        ) : undefined
      }
    >
      <IconPicker symbols emojiOnly choice={shown} onChange={setPicked} onTab={setTab} />
      <FolderColorSwatches chosen={color ?? folder.color ?? ''} onChoose={setColor} />
      {tab === 'emoji' && <p className="sh-help">{t('folder-icon.aide')}</p>}
    </Sheet>
  )
}
