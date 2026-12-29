// The names of the toolbar buttons and what VoiceOver hears while one is moved (board PB02).

import { t } from '@shared/i18n'
import { slotPlace } from '@shared/toolbar-drag'
import type { ToolbarButton, ToolbarLayout, ToolbarSlot } from '@shared/toolbar-layout'

const IN_MORE: readonly ToolbarSlot[] = ['purge', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']

export const buttonName = (button: ToolbarButton | ToolbarSlot): string =>
  ({
    sidebar: t('toolbar-layout.sidebar'),
    reload: t('toolbar.actualiser'),
    purge: t('toolbar.vider-le-cache-et-recharger'),
    star: t('toolbar-layout.star'),
    link: t('toolbar.copier-l-adresse'),
    site: t('toolbar.infos-et-reglages-du-site'),
    extensions: t('toolbar.extensions'),
    capture: t('toolbar.capture'),
    downloads: t('toolbar.telechargements'),
    split: t('toolbar.vue-scindee'),
    reader: t('toolbar.lecture'),
    floating: t('toolbar.fenetre-flottante'),
    translate: t('toolbar.traduire'),
    annotate: t('toolbar.annoter'),
    share: t('toolbar.partager'),
    nav: t('toolbar-layout.nav'),
    address: t('toolbar-layout.address')
  })[button]

export function dragAnnouncement(what: 'grabbed' | 'lifted' | 'moved' | 'dropped' | 'added' | 'removed' | 'cancelled', layout: ToolbarLayout, slot: ToolbarSlot): string {
  const name = buttonName(slot)
  // Only what « Plus d’actions » really lists is said to stay there.
  if (what === 'removed') return IN_MORE.includes(slot) ? t('toolbar-drag.removed-menu', { name }) : t('toolbar-drag.removed', { name })
  // A button still in the palette has no position to give back.
  if ((layout.hidden as readonly ToolbarSlot[]).includes(slot)) return t(what === 'lifted' ? 'toolbar-drag.lifted-hidden' : 'toolbar-drag.cancelled-hidden', { name })
  const place = slotPlace(layout, slot)
  const values = { name, position: String(place.position), total: String(place.total) }
  if (what === 'moved') return place.after === null ? t('toolbar-drag.moved-first', values) : t('toolbar-drag.moved-after', { ...values, previous: buttonName(place.after) })
  if (what === 'lifted') return t('toolbar-drag.lifted', values)
  if (what === 'grabbed') return t('toolbar-drag.grabbed', values)
  if (what === 'dropped') return t('toolbar-drag.dropped', values)
  if (what === 'added') return t('toolbar-drag.added', values)
  return t('toolbar-drag.cancelled', values)
}
