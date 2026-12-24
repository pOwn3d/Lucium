// The panel of ⌃Tab (refonte A06): a row of previews of the tabs in the order they were used (the selected one ringed with the accent), each with its
// title, space and domain, with the icon of the site large where there is no picture; then the reminder of the keys. The title, space and site of the
// selected one are also said to a screen reader. The order and the keys are not drawn here: the shell has them.
// The shell moves the selection (`onCycleIndex`) as Tab is pressed and ends the panel when ⌃ is released; this only draws it.

import { useEffect, useRef, useState } from 'react'
import type { CycleCard, CycleMember } from '@shared/tab-cycle'
import { api, useSnapshot } from './api'
import './tab-cycle.css'
import { t } from '@shared/i18n'
import { formatAcceleratorFor, platformOf } from '@shared/platform'
import { iconSource } from '@shared/site-icon'
import { SizedIcon } from './ui/SizedIcon'

/** The little icon of a tab: its emoji, its site icon, or a grey square. */
function Icon({ member }: { member: CycleMember }) {
  if (member.icon) return <span className="tc-icon tc-emoji">{member.icon}</span>
  const source = iconSource(member.faviconUrl)
  if (source) return <img className="tc-icon" src={source} alt="" draggable={false} />
  return <span className="tc-icon tc-blank" />
}

/** The picture of a page; without one (never shown), the icon of its site, large. */
function Picture({ member }: { member: CycleMember }) {
  if (member.thumb) return <img className="tc-img" src={member.thumb} alt="" draggable={false} />
  const source = member.icon ? undefined : iconSource(member.faviconUrl)
  return (
    <div className="tc-none">
      {member.icon ? <span className="tc-big tc-big-emoji">{member.icon}</span> : source ? <img className="tc-big" src={source} alt="" draggable={false} /> : <SizedIcon name="globe" size={30} />}
    </div>
  )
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
  const where = (card: CycleCard): string => [space, card.members.length > 1 ? t('tab-cycle.vue-scindee') : card.members[0]!.host].filter(Boolean).join(' · ')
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
            {/* The option is named by its label: these two lines are for the eyes. */}
            <div className="tc-name" aria-hidden="true">
              {card.members.map((m) => (m.thumb ? <Icon key={m.id} member={m} /> : null))}
              <span>{titles(card)}</span>
            </div>
            <div className="tc-host" aria-hidden="true">
              {where(card)}
            </div>
          </div>
        ))}
      </div>
      {/* Said by a screen reader at each step; each card shows the same words, so this is not drawn. */}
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
