// The panel of ⌃Tab (refonte A06): a row of previews of the tabs in the order they were used (the selected one ringed with the accent), the title, the
// site and the space of the selected one under the row, and the reminder of the keys. The order and the keys are not drawn here: the shell has them.
// The shell moves the selection (`onCycleIndex`) as Tab is pressed and ends the panel when ⌃ is released; this only draws it.

import { useEffect, useRef, useState } from 'react'
import type { CycleCard, CycleMember } from '@shared/tab-cycle'
import { api, useSnapshot } from './api'
import './tab-cycle.css'
import { t } from '@shared/i18n'
import { formatAcceleratorFor, platformOf } from '@shared/platform'
import { iconSource } from '@shared/site-icon'
import { SizedIcon } from './ui/SizedIcon'

const EYE_OFF = (
  <SizedIcon name="eye-off" size={30} />
)

/** The little icon of a tab: its emoji, its site icon, or a grey square. */
function Icon({ member }: { member: CycleMember }) {
  if (member.icon) return <span className="tc-icon tc-emoji">{member.icon}</span>
  const source = iconSource(member.faviconUrl)
  if (source) return <img className="tc-icon" src={source} alt="" draggable={false} />
  return <span className="tc-icon tc-blank" />
}

function Picture({ member }: { member: CycleMember }) {
  return member.thumb ? <img className="tc-img" src={member.thumb} alt="" draggable={false} /> : <div className="tc-none">{EYE_OFF}</div>
}

/** The reminder of the keys is shown the first three times the panel is opened, then no more (planche A06). Only a count is kept, on this Mac. */
export const CYCLE_HINT_USES = 3
const CYCLE_HINT_KEY = 'lucium.tabCycleUses'

function readCycleUses(): number {
  try {
    const kept = Number(window.localStorage.getItem(CYCLE_HINT_KEY))
    return Number.isInteger(kept) && kept > 0 ? Math.min(kept, CYCLE_HINT_USES) : 0
  } catch (error) {
    console.warn('[tab-cycle] the count of openings could not be read:', error)
    return 0
  }
}

/** One more opening. */
function writeCycleUses(uses: number): void {
  try {
    window.localStorage.setItem(CYCLE_HINT_KEY, String(Math.min(uses, CYCLE_HINT_USES)))
  } catch (error) {
    console.warn('[tab-cycle] the count of openings could not be kept:', error)
  }
}

export function TabCycle({ cards, index: first }: { cards: CycleCard[]; index: number }) {
  const [index, setIndex] = useState(first)
  // Read once, before this opening is counted: the reminder stays for the whole of the third.
  const [uses] = useState(readCycleUses)
  const selected = useRef<HTMLDivElement>(null)
  // An effect hands React what it returns to undo it: a bare `scrollIntoView(...)` or the bridge's remover as the whole body would hand it
  // something that is not a function, and React then unmounts the whole layer for good (every panel after this one is blank).
  useEffect(() => {
    const off = api().onCycleIndex(setIndex)
    return () => {
      off()
    }
  }, [])
  // Many tabs: the row scrolls, and keeps the selection in view.
  useEffect(() => {
    selected.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [index])
  const snapshot = useSnapshot()
  const platform = platformOf(snapshot?.platform)
  // ⌃Tab goes through the tabs of the space on screen: its name is theirs.
  const space = snapshot?.state.spaces.find((each) => each.id === snapshot.state.activeSpaceId)?.name
  // A private window writes nothing: neither the count nor anything else. It is counted once the window is known to be an ordinary one.
  const counted = useRef(false)
  const ordinary = snapshot !== null && snapshot !== undefined && snapshot.private !== true
  useEffect(() => {
    if (!ordinary || counted.current) return
    counted.current = true
    writeCycleUses(uses + 1)
  }, [ordinary, uses])
  const chosen = cards[index]
  const titles = (card: CycleCard): string => card.members.map((m) => m.title).join(' · ')
  const where = (card: CycleCard): string => [card.members.length > 1 ? t('tab-cycle.vue-scindee') : card.members[0]!.host, space].filter(Boolean).join(' · ')
  return (
    <div className="tc-panel" role="group" aria-label={t('tab-cycle.onglets-recents')}>
      <div className="tc-cards" role="listbox" aria-label={t('tab-cycle.onglets-recents')}>
        {cards.map((card, i) => (
          <div key={card.id} ref={i === index ? selected : undefined} className={`tc-card ${i === index ? 'selected' : ''}`} role="option" aria-selected={i === index} aria-label={`${titles(card)} · ${where(card)}`}>
            <div className={`tc-thumb ${card.members.length > 1 ? `pair ${card.grid ? `grid span-${card.grid.span ?? 'none'}` : (card.orientation ?? 'horizontal')}` : ''}`}>
              {card.members.map((m) => (
                <Picture key={m.id} member={m} />
              ))}
            </div>
            <div className="tc-icons" aria-hidden="true">
              {card.members.map((m) => (
                <Icon key={m.id} member={m} />
              ))}
            </div>
          </div>
        ))}
      </div>
      {/* Said by a screen reader at each step. */}
      <div className="tc-chosen" aria-live="polite" aria-atomic="true">
        <b>{chosen ? titles(chosen) : ''}</b>
        <span>{chosen ? where(chosen) : ''}</span>
      </div>
      {uses < CYCLE_HINT_USES && (
        <div className="tc-bar">
          <span><kbd>{formatAcceleratorFor('Ctrl+Tab', platform)}</kbd> {t('tab-cycle.suivant')}</span>
          <span><kbd>{formatAcceleratorFor('Ctrl+Shift+Tab', platform)}</kbd> {t('tab-cycle.precedent')}</span>
          <span>{t('tab-cycle.relachez-ctrl', { key: platform === 'darwin' ? '⌃' : 'Ctrl' })}</span>
          <span><kbd>{t('tab-cycle.echap')}</kbd> {t('tab-cycle.annuler')}</span>
        </div>
      )}
    </div>
  )
}
