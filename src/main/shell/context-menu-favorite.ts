// The context menu of a favourite of the sidebar (context-menus.ts, kind `favorite`).

import type { MenuItemConstructorOptions } from 'electron'
import type { MenuTarget } from '@shared/ipc'
import { isPlusAnchor } from '@shared/plus-menu'
import { activeTab, splitFor, tabOpenedSince } from '@shared/sidebar'
import { spaceGlyph } from '@shared/space-icon'
import { favoriteProfile, favoritesOf } from '@shared/favorite-scope'
import { isNavigableUrl } from '@shared/url'
import { t } from '@shared/i18n'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { block, entry, shareItem, template, writeClipboard, type MenuContext } from './context-menu-kit'
import { hasShareMenu } from './share-menu'

export function favoriteMenuItems(target: Extract<MenuTarget, { kind: 'favorite' }>, browser: Browser, store: StateStore, context: MenuContext): MenuItemConstructorOptions[] {
  const state = store.get()
  const act = (action: Parameters<Browser['dispatch']>[0]) => () => browser.dispatch(action)
  const favorite = state.favorites.find((f) => f.id === target.id)
  if (!favorite) return []
  const active = activeTab(state)
  const otherSpaces = state.spaces
  // Where the page on screen could replace this favourite's address: a page that can be opened and that no other favourite of the profile has.
  const replaceable = !!active && isNavigableUrl(active.url) && active.url !== favorite.url && !favoritesOf(state, favoriteProfile(favorite)).some((f) => f.url === active.url)
  const copyLink = () => writeClipboard(browser, browser.copyable(favorite.url), () => undefined)
  // Its place among the favourites of its profile, which is the row it is moved in.
  const mine = favoritesOf(state, favoriteProfile(favorite))
  const at = mine.indexOf(favorite)
  // The pages this favourite has open (one per space, at most), the sleeping ones left out: they have no sound to cut. A page of a favourite has no row
  // in the sidebar, hence no tab menu: the tile is where it is muted.
  const live = new Set(browser.livePageIds())
  const pages = state.tabs.filter((tab) => tab.favoriteId === favorite.id && live.has(tab.id)).map((tab) => tab.id)
  const isMuted = (id: string): boolean => browser.snapshot().runtime.tabs[id]?.muted === true
  const muted = pages.length > 0 && pages.every(isMuted)
  // The menu of a favourite (MENUS.md § 1.7). There is nothing to duplicate (two favourites of a profile never share an address) and no icon to change. Moving a tile
  // up or down has its two entries
  // (and ⌥↑ / ⌥↓ on the focused tile, favorite-move.ts); « Revenir à l'adresse épinglée » and « Remplacer… » are there only while they serve, « Couper le son » while a page plays.
  const playing = pages.some((id) => browser.snapshot().runtime.tabs[id]?.audible === true)
  return template(
    [
      block(t('ctx.bloc-ouvrir'), [
        entry('split', {
          label: t('ctx.ouvrir-en-vue-scindee'),
          enabled: !!active && splitFor(state, active.id) === undefined,
          click: () => {
            const before = store.get()
            const beside = activeTab(before)
            browser.dispatch({ type: 'tab/open', url: favorite.url })
            // Only the tab just made is paired: when the opening was refused, the last tab of the state is one that was already there.
            const opened = tabOpenedSince(before, store.get())
            if (beside && opened) browser.dispatch({ type: 'split/create', tabId: beside.id, withTabId: opened.id })
          }
        }),
        entry('mini', { label: t('ctx.ouvrir-dans-une-mini-fenetre'), click: () => browser.openLittle(favorite.url) })
      ]),
      block(t('ctx.bloc-copier-et-partager'), [entry('copy', { label: t('ctx.copier-le-lien'), click: copyLink }), ...(hasShareMenu() ? [entry('share', shareItem(favorite.url))] : [])]),
      block(t('ctx.bloc-organiser'), [
        entry('move', {
          label: t('ctx.deplacer-vers-l-espace'),
          enabled: otherSpaces.length > 0,
          submenu: otherSpaces.map((sp) => ({
            label: `${spaceGlyph(sp)} ${sp.name}`,
            // The tile becomes a pinned tab of that space.
            click: () => {
              const before = store.get()
              browser.dispatch({ type: 'tab/open', url: favorite.url, spaceId: sp.id, background: true })
              // The opening may be refused: the tile then stays, and no tab that was already there (one at the same address, say) is pinned for it.
              const created = tabOpenedSince(before, store.get())
              if (!created) return
              browser.dispatch({ type: 'tab/pin', id: created.id })
              browser.dispatch({ type: 'favorite/remove', id: favorite.id })
            }
          }))
        }),
        entry('up', { label: t('ctx.deplacer-vers-le-haut'), enabled: at > 0, click: act({ type: 'favorite/move', id: favorite.id, direction: -1 }) }),
        entry('down', { label: t('ctx.deplacer-vers-le-bas'), enabled: at >= 0 && at < mine.length - 1, click: act({ type: 'favorite/move', id: favorite.id, direction: 1 }) })
      ]),
      block(t('ctx.bloc-personnaliser'), [
        entry('rename', { label: t('ctx.renommer'), enabled: !browser.isPrivate(), click: () => browser.openOverlay({ panel: 'favorite', favoriteId: favorite.id, ...(isPlusAnchor(target.anchor) ? { anchor: target.anchor } : {}) }) }),
        ...(!!active && active.url !== favorite.url ? [entry('link', { label: t('sidebar.revenir-a-l-adresse-epinglee'), click: () => browser.submitUrl(favorite.url, 'current') })] : []),
        ...(replaceable ? [entry('link', { label: t('ctx.remplacer-l-adresse-epinglee-par-la-page'), click: act({ type: 'favorite/edit', id: favorite.id, patch: { url: active?.url } }) })] : []),
        ...(pages.length > 0 && (muted || playing)
          ? [entry('mute', { label: muted ? t('ctx.retablir-le-son') : t('ctx.couper-le-son'), click: () => pages.filter((id) => isMuted(id) === muted).forEach((id) => browser.toggleMute(id)) })]
          : [])
      ]),
      block(t('ctx.bloc-retirer'), [entry('star', { label: t('sidebar.retirer-des-favoris'), click: act({ type: 'favorite/remove', id: favorite.id }) }, true)], true)
    ],
    context
  )
}
