// The picker hung under the icon of the space at the head of the sidebar (planche A10): symbols or emoji, worn at once, « Aucune icône » back to
// the initial of the name. The whole sheet of the space keeps the letters and the picture.

import { t } from '@shared/i18n'
import type { PlusAnchor } from '@shared/plus-menu'
import { choiceOf, choicePatch, cleanIconLetter, type SpaceIconChoice } from '@shared/space-icon'
import { api, useSnapshot } from './api'
import { IconPicker } from './IconPicker'
import './space-icon-popover.css'

const WIDTH = 320
const HEIGHT = 420
const MARGIN = 8

export function SpaceIconPopover({ spaceId, anchor }: { spaceId: string; anchor: PlusAnchor }) {
  const snapshot = useSnapshot()
  const act = api()
  const space = snapshot?.state.spaces.find((each) => each.id === spaceId)
  if (!space) return null
  const choice = choiceOf(space)
  const wear = (next: SpaceIconChoice) => void act.dispatch({ type: 'space/update', id: space.id, patch: choicePatch(next) })
  const left = Math.max(MARGIN, Math.min(anchor.x, window.innerWidth - WIDTH - MARGIN))
  const top = Math.max(MARGIN, Math.min(anchor.y + anchor.height + 6, window.innerHeight - HEIGHT - MARGIN))
  const title = t('icon-picker.espace-name', { name: space.name })
  return (
    <div className="space-icon-popover" role="dialog" aria-label={title} style={{ left, top, width: WIDTH, maxHeight: HEIGHT }}>
      <p className="sip-title">{title}</p>
      {/* `emojiOnly` keeps the two tabs of the planche: the letters are what « Aucune icône » gives. */}
      <IconPicker
        symbols
        emojiOnly
        choice={choice}
        onChange={wear}
        onNone={() => wear({ ...choice, kind: 'letter', letter: cleanIconLetter(space.name.slice(0, 1)) ?? choice.letter })}
      />
    </div>
  )
}
