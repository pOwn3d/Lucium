// The bar over a pane of a split view (SPEC § 18.5): 28 px, the icon of the site (14 px), its domain, then « Agrandir ce volet », « Plus d'actions » and
// « Fermer ce volet » (22 px). The buttons show under the pointer, while the keyboard is in the bar, and always in the pane that has the focus; hidden, they
// stay in the order of Tab. Everything else the strip of a pane carried before (back, forward, reload, the address, the page tools, the extensions) is in
// the menu of « Plus » (main/shell/context-menu-split.ts): nothing was taken away. Two marks stay on the bar, as they are states and not actions to look
// for: « Non sécurisé » and the capture of the sound by an extension.

import type { CSSProperties } from 'react'
import type { RuntimeState, TabItem } from '@shared/model'
import type { ToolbarKeys, ToolbarSuffixes } from '@shared/keybindings'
import { displayAddress } from '@shared/internal-page'
import { toolbarAddress } from '@shared/toolbar'
import { addressLabel, saysNotSecure } from '@shared/url'
import { t } from '@shared/i18n'
import { api } from './api'
import { rectOf } from './anchor'
import { AppMenuButton } from './AppMenuButton'
import { TabMark } from './TabPicture'
import { CaptureMark } from './Toolbar'
import { tipProps } from './tooltip'
import { Icon } from './ui/Icon'
import './ui/ui.css'
import './pane-bar.css'

export interface PaneBarProps {
  tab: TabItem | undefined
  runtime: RuntimeState
  /** The pane has the focus: its buttons always show, and the menu of « Plus » offers the page and its tools. */
  focused: boolean
  /** Where the bar sits over its pane (window coordinates of the layer). */
  style: CSSProperties
  /** Room kept empty at the start of the bar for the traffic lights (a bar of the top row with the sidebar at the right). */
  leading?: number
  /** « Vue scindée » is on the toolbar: the focused pane shows it lit; `full`: no pane can be added. */
  splitButton?: 'open' | 'full' | undefined
  /** The button ☰ starts the bar: the window has no menu bar (Windows) and this bar is at the window's top left. */
  menu?: boolean
  /** The buttons of the system lie over the end of this bar (the window's top right). */
  underControls?: boolean
  /** The bar drags the window (Réglages › « Déplacer la fenêtre depuis la barre d'outils »). */
  draggable?: boolean
  /** Setting `tabStateBadges`: a thin line at the foot of the bar while the page loads. */
  badges?: boolean
  keys?: Pick<ToolbarKeys, 'closeSplitPane'> | undefined
  suffixes?: Pick<ToolbarSuffixes, 'closeSplitPane'> | undefined
  onSelect: () => void
  onClose: () => void
  onExpand: () => void
}

export function PaneBar({ tab, runtime, focused, style, leading = 0, menu = false, underControls = false, draggable = false, badges = false, splitButton, keys, suffixes, onSelect, onClose, onExpand }: PaneBarProps) {
  const info = tab ? runtime.tabs[tab.id] : undefined
  const address = tab ? toolbarAddress(tab.url, false) : { host: '', rest: '' }
  // What stands for the site is taken from the address alone, never from the title, which the page writes.
  const domain = tab ? address.host || addressLabel(tab.url) : ''
  const insecure = tab ? saysNotSecure(tab.url, info?.untrustedCertificate === true) : false
  const closeKeys = keys?.closeSplitPane ?? []
  return (
    <div
      className={`lu pane-bar${focused ? ' focused' : ''}${draggable ? ' draggable' : ''}`}
      role="group"
      aria-label={t('split-bar.barre-du-volet', { name: domain })}
      style={{ ...(leading > 0 ? { paddingLeft: 6 + leading } : {}), ...style }}
      // A pane that has not the focus takes it on the first press, wherever it lands on its bar.
      onMouseDown={focused ? undefined : onSelect}
    >
      {menu && <AppMenuButton className="pb-button" />}
      <span className="pb-icon" aria-hidden="true">
        {tab && <TabMark tab={tab} />}
      </span>
      {tab?.private === true && (
        <span className="pb-private" role="img" aria-label={t('toolbar.navigation-privee')}>
          <Icon name="mask" />
        </span>
      )}
      {/* The whole visible field opens the command bar on the address (the click of the domain comes up to here); the rest of the bar moves the window. */}
      <span className="pb-address" onClick={() => api().openOverlay({ panel: 'commandbar', mode: 'current', initial: tab ? displayAddress(tab.url) : '' })}>
        <button type="button" className="pb-domain" aria-label={domain ? t('toolbar.modify-address', { host: domain }) : t('toolbar.saisir-une-adresse')}>
          {domain}
        </button>
        {insecure && (
          <span className="tb-insecure" title={info?.untrustedCertificate === true ? t('toolbar.certificat-non-valide-accepte') : t('toolbar.connexion-http-sans-chiffrement')}>
            {t('toolbar.non-securise')}
          </span>
        )}
      </span>
      {tab && info?.capturedBy !== undefined && <CaptureMark by={info.capturedBy} tabId={tab.id} />}
      <span className="pb-actions">
        {focused && splitButton !== undefined && (
          // Unavailable without `disabled`, as on the toolbar: it stays in the order of Tab and says why.
          <button type="button" className="pb-button pb-split" data-action="pane-split" aria-label={t('toolbar.vue-scindee')} aria-pressed="true" aria-disabled={splitButton === 'full' ? true : undefined} {...tipProps(t('toolbar.vue-scindee'), undefined, undefined, undefined, splitButton === 'full' ? t('split-drop.quatre-volets-au-plus') : undefined)} onClick={splitButton === 'full' ? undefined : () => api().openOverlay({ panel: 'commandbar', mode: 'split', initial: '' })}>
            <Icon name="split" />
          </button>
        )}
        <button type="button" className="pb-button" data-action="pane-expand" aria-label={t('split-bar.agrandir-ce-volet')} {...tipProps(t('split-bar.agrandir-ce-volet'))} disabled={!tab} onClick={onExpand}>
          <Icon name="expand" />
        </button>
        <button
          type="button"
          className="pb-button"
          data-action="pane-more"
          aria-label={t('toolbar.plus-d-actions')}
          aria-haspopup="menu"
          {...tipProps(t('toolbar.plus-d-actions'))}
          disabled={!tab}
          onClick={(event) => {
            if (!tab) return
            // The page and its tools are offered for the pane that has the focus: a click from the keyboard on a pane that has not it gives it first.
            if (!focused) onSelect()
            api().showMenu({ kind: 'split', id: tab.id, anchor: rectOf(event.currentTarget) })
          }}
        >
          <Icon name="more" />
        </button>
        <button type="button" className="pb-button" data-action="pane-close" aria-label={t('toolbar.fermer-ce-volet')} {...tipProps(`${t('toolbar.fermer-ce-volet')}${suffixes?.closeSplitPane ?? ''}`, closeKeys.length > 0 ? [...closeKeys] : undefined)} onClick={onClose}>
          <Icon name="close" />
        </button>
      </span>
      {underControls && <span className="tb-controls-room" aria-hidden="true" />}
      {badges && info?.loading === true && <div className="tb-progress" role="progressbar" aria-label={t('tab-state.chargement')} />}
    </div>
  )
}
