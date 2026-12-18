// Settings › Onglets et fenêtres › « Carte de survol des onglets » (mockup J04): the card and its picture, then the actions of its bar, in an order the
// person chooses (drag, or ⌥↑ / ⌥↓ and Suppr on the row), with what the card of the tab on screen looks like.

import { useState, type KeyboardEvent } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { t } from '@shared/i18n'
import { tabName, type TabItem } from '@shared/model'
import { activeTab } from '@shared/sidebar'
import { PLATFORM_FACTS, platformOf } from '@shared/platform'
import { tabCardPreview } from '@shared/tab-card-preview'
import { TAB_CARD_ACTIONS, TAB_CARD_DEFAULT, TAB_CARD_SLOTS, moveEntry, tabCardIcon, tabCardSlots, type TabCardActionId, type TabCardCommand } from '@shared/tab-card'
import { cardLine, iconOf, useTabResources } from './HoverCard'
import { Check, Group } from './settings-parts'
import { Icon } from './ui/Icon'
import './tab-card-settings.css'

/** The words of each action, those of the right-click menu of a tab. */
export const tabCardLabel = (command: TabCardCommand): string => {
  const labels: Record<TabCardCommand, () => string> = {
    pin: () => t('ctx.epingler'),
    sleep: () => t('ctx.mettre-en-veille'),
    copy: () => t('ctx.copier-le-lien'),
    duplicate: () => t('ctx.dupliquer'),
    reload: () => t('toolbar.actualiser'),
    mute: () => t('ctx.couper-le-son'),
    readLater: () => t('menu.lire-plus-tard'),
    bookmark: () => t('menu.ajouter-aux-signets'),
    split: () => t('toolbar.ajouter-une-vue-scindee'),
    little: () => t('ctx.ouvrir-dans-une-mini-fenetre'),
    move: () => `${t('ctx.deplacer-vers-l-espace')}…`,
    remind: () => `${t('reminder.me-le-rappeler')}…`,
    archive: () => t('menu.archiver-l-onglet'),
    share: () => `${t('keybindings.partager')}…`,
    close: () => t('ctx.fermer-l-onglet')
  }
  return labels[command]()
}

/** What a row becomes on a tab in another state, or when it is there at all (mockup J04). */
const tabCardNote = (command: TabCardCommand): string | null => {
  if (command === 'pin') return t('tab-card.note-epingler', { name: t('ctx.desepingler') })
  if (command === 'sleep') return t('tab-card.note-veille', { name: t('sleep.reveiller') })
  return command === 'mute' ? t('tab-card.note-son') : null
}

function RowName({ id }: { id: TabCardActionId }) {
  const note = tabCardNote(id)
  return (
    <>
      <span className="tab-card-list-icon">
        {/* The icons of the card of a tab that is neither pinned, asleep nor muted. */}
        <Icon name={tabCardIcon(id, { pinned: false, asleep: false, muted: false })} />
      </span>
      <span>
        {tabCardLabel(id)}
        {note && <span className="tab-card-list-when">{note}</span>}
      </span>
    </>
  )
}

/** The card of the tab on screen, as its row would show it: the name, the site and the memory, the buttons that apply to it. */
function Preview({ snapshot, tab }: { snapshot: UiSnapshot; tab: TabItem }) {
  const { settings } = snapshot.state
  const runtime = snapshot.runtime?.tabs[tab.id]
  const reading = useTabResources(tab.id, settings.showTabMemory)
  const line = cardLine(tab, runtime, reading, { preview: settings.hoverCards, resources: settings.showTabMemory, badges: settings.tabStateBadges })
  const { shown, more } = tabCardSlots(tabCardPreview(snapshot.state, tab, runtime, { privateWindow: snapshot.private === true, shareSheet: PLATFORM_FACTS[platformOf(snapshot.platform)].shareSheet }))
  return (
    <div className="tab-card-preview" role="img" aria-label={t('tab-card.apercu')}>
      <div className="tab-card-preview-title">{tabName(tab)}</div>
      {line && <div className="tab-card-preview-line">{line}</div>}
      <div className="tab-card-preview-bar">
        {[...shown, ...(more.length > 0 ? (['more'] as const) : []), 'close' as const].map((id) => (
          <span key={id} data-command={id} className={id === 'close' ? 'tab-card-preview-close' : undefined}>
            <Icon name={iconOf(id, tab, runtime)} />
          </span>
        ))}
      </div>
    </div>
  )
}

export function TabCardSettings({ snapshot, update }: { snapshot: UiSnapshot; update: (patch: Partial<Settings>) => void }) {
  const { settings } = snapshot.state
  const chosen = settings.tabCardActions
  const [dragged, setDragged] = useState<number | null>(null)
  const set = (tabCardActions: TabCardActionId[]) => update({ tabCardActions })
  const move = (from: number, to: number) => set(moveEntry(chosen, from, to))
  const remove = (id: TabCardActionId) => set(chosen.filter((one) => one !== id))
  const others = TAB_CARD_ACTIONS.filter((id) => !chosen.includes(id))
  const tab = activeTab(snapshot.state)

  const onKey = (e: KeyboardEvent<HTMLLIElement>, index: number) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      const to = index + (e.key === 'ArrowUp' ? -1 : 1)
      if (to < 0 || to >= chosen.length) return
      move(index, to)
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      remove(chosen[index]!)
    }
  }

  return (
    <Group id="tabcard" keys={['tabCardActions']} title={t('tab-card.titre')}>
      <Check settingKey="tabCard" label={t('settings.afficher-l-infobulle-d-un-onglet')} hint={t('settings.l-infobulle-d-un-onglet-montre-son-nom')} checked={settings.tabCard} onChange={(tabCard) => update({ tabCard })} />
      <Check settingKey="tabCardImage" label={t('settings.image-de-la-page-dans-l-infobulle')} hint={t('settings.une-vignette-de-la-page-quand-les-apercus')} checked={settings.tabCardImage} onChange={(tabCardImage) => update({ tabCardImage })} />
      <div className="pref-row tab-card-choice">
        <div className="tab-card-choice-head">
          {t('tab-card.actions-de-la-carte')}
          <div className="pref-hint">{t('tab-card.glisser')}</div>
        </div>
        {tab && <Preview snapshot={snapshot} tab={tab} />}
        <ul className="tab-card-list">
          {chosen.map((id, index) => (
            <li
              key={id}
              data-action={id}
              className={index === TAB_CARD_SLOTS - 1 && chosen.length > TAB_CARD_SLOTS ? 'beyond' : undefined}
              data-limit={index === TAB_CARD_SLOTS - 1 && chosen.length > TAB_CARD_SLOTS ? t('tab-card.au-dela') : undefined}
              tabIndex={0}
              draggable
              onKeyDown={(e) => onKey(e, index)}
              onDragStart={(e) => {
                e.dataTransfer?.setData('text/plain', id)
                setDragged(index)
              }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(e) => dragged !== null && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (dragged !== null) move(dragged, index)
                setDragged(null)
              }}
            >
              <Icon name="grip" />
              <RowName id={id} />
              <button type="button" className="tab-card-list-button" title={t('tab-card.retirer-name', { name: tabCardLabel(id) })} aria-label={t('tab-card.retirer-name', { name: tabCardLabel(id) })} onClick={() => remove(id)}>
                <Icon name="close" />
              </button>
            </li>
          ))}
          <li className="fixed">
            <span className="tab-card-list-icon">
              <Icon name="close" />
            </span>
            <span>{tabCardLabel('close')}</span>
            <span className="tab-card-list-note">{t('tab-card.toujours-a-droite')}</span>
          </li>
        </ul>
        {others.length > 0 && (
          <>
            <div className="tab-card-choice-head">{t('tab-card.autres-actions')}</div>
            <ul className="tab-card-list">
              {others.map((id) => (
                <li key={id} data-other={id}>
                  <RowName id={id} />
                  <button type="button" className="tab-card-list-button" title={t('tab-card.ajouter-name', { name: tabCardLabel(id) })} aria-label={t('tab-card.ajouter-name', { name: tabCardLabel(id) })} onClick={() => set([...chosen, id])}>
                    <Icon name="plus" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <button type="button" className="link-button" onClick={() => set([...TAB_CARD_DEFAULT])}>
          {t('tab-card.retablir')}
        </button>
        <div className="pref-hint">{t('tab-card.clavier')}</div>
      </div>
    </Group>
  )
}
