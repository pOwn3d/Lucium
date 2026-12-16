// The picker hung under the icon of the space at the head of the sidebar (planche A10): symbols or emoji, worn at once, « Aucune icône » back to
// the initial of the name. The whole sheet of the space keeps the letters and the picture.

import { t } from '@shared/i18n'
import type { PlusAnchor } from '@shared/plus-menu'
import { choiceOf, choicePatch, cleanIconLetter, type SpaceIconChoice } from '@shared/space-icon'
import { api, useSnapshot } from './api'
import { IconPicker } from './IconPicker'
import { Popover } from './ui/surfaces'
import './space-icon-popover.css'

export function SpaceIconPopover({ spaceId, anchor }: { spaceId: string; anchor: PlusAnchor }) {
  const snapshot = useSnapshot()
  const act = api()
  const space = snapshot?.state.spaces.find((each) => each.id === spaceId)
  if (!space) return null
  const choice = choiceOf(space)
  const wear = (next: SpaceIconChoice) => void act.dispatch({ type: 'space/update', id: space.id, patch: choicePatch(next) })
  return (
    <Popover anchor={anchor} className="space-icon-popover" title={t('icon-picker.espace-name', { name: space.name })} onClose={() => void act.closeOverlay()}>
      {/* `emojiOnly` keeps the two tabs of the planche: the letters are what « Aucune icône » gives. */}
      <IconPicker
        symbols
        emojiOnly
        choice={choice}
        onChange={wear}
        onNone={() => wear({ ...choice, kind: 'letter', letter: cleanIconLetter(space.name.slice(0, 1)) ?? choice.letter })}
      />
    </Popover>
  )
}
