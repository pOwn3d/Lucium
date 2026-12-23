// The mark of a window whose profile is routed by a VPN extension (shared/extension-proxy.ts), with the way to stop it (mock-up PX01). It stays at the
// foot of the sidebar, above the choice of the space, as long as the proxy is set, whether or not the extension runs: the pages of the profile go
// through that proxy or nowhere. A click opens a popover, drawn over the window so that the folded column has it in place too.

import type { ExtensionInfo } from '@shared/ipc'
import type { Settings } from '@shared/model'
import type { PlusAnchor } from '@shared/plus-menu'
import { routeOf } from '@shared/extension-proxy'
import { profileLabel } from '@shared/profiles'
import { t } from '@shared/i18n'
import { useEffect, useState } from 'react'
import { rectOf } from './anchor'
import { api, useSnapshot } from './api'
import { ProxyGlyph } from './sidebar-icons'
import { Popover } from './ui/surfaces'
import './proxy-popover.css'

interface Of {
  settings: Pick<Settings, 'profiles'>
  profileId: string
  extensions: readonly ExtensionInfo[]
}

/** What the mark says of the proxy of a profile, or null when no extension routes it. */
function proxyOf({ settings, profileId, extensions }: Of) {
  const pilot = settings.profiles[profileId]?.proxyPilot
  const route = routeOf(pilot)
  if (!pilot || !route) return null
  const extension = extensions.find((each) => each.id === pilot.id && each.profileId === profileId)
  return { id: pilot.id, name: pilot.name, server: route.server, stopped: !extension?.enabled, loaded: extension !== undefined }
}

type MarkProps = Of & {
  /** The folded column: the icon and the dot alone, with the column's own class and bubble. */
  compact?: boolean
  className?: string
  bubble?: (label: string) => object
  /** How many times the proxy failed a page: the mark blinks once at each, to show where the proxy comes from. */
  failures?: number
}

export function ProxyPilotMark({ compact = false, failures = 0, className = 'sb-proxy-mark', bubble, ...of }: MarkProps) {
  const proxy = proxyOf(of)
  // The failures already there when the mark shows a profile are old news: one mark serves every space, and each profile has its own count.
  const [seen, setSeen] = useState({ profileId: of.profileId, failures })
  if (seen.profileId !== of.profileId) setSeen({ profileId: of.profileId, failures })
  if (!proxy) return null
  const label = t('sidebar.proxy-actif-name', { name: proxy.name })
  return (
    <button
      type="button"
      className={className}
      {...(bubble ? bubble(label) : { title: `${proxy.name} (${proxy.server})` })}
      aria-label={label}
      aria-haspopup="dialog"
      onClick={(event) => api().openOverlay({ panel: 'proxy', anchor: rectOf(event.currentTarget), profileId: of.profileId })}
    >
      {/* A new key draws the two anew, which runs the blink once again. */}
      <span key={failures} className={failures > seen.failures ? 'sb-proxy-face blink' : 'sb-proxy-face'}>
        <ProxyGlyph />
        {!compact && <span className="sb-proxy-words">{t('sidebar.proxy-repere', { name: proxy.name })}</span>}
        <span className="sb-proxy-dot" aria-hidden="true" />
      </span>
    </button>
  )
}

/** The popover of the mark: the extension, what it covers, « Arrêter le proxy » and « Ouvrir l'extension ». It closes when the proxy goes away. */
export function ProxyPopover({ anchor, profileId }: { anchor: PlusAnchor; profileId: string }) {
  const snapshot = useSnapshot()
  const act = api()
  const proxy = snapshot ? proxyOf({ settings: snapshot.state.settings, profileId, extensions: snapshot.extensions }) : null
  const gone = snapshot !== null && !proxy
  useEffect(() => {
    if (gone) act.closeOverlay()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only the proxy going away closes it
  }, [gone])
  if (!snapshot || !proxy) return null
  return (
    <Popover anchor={anchor} side="top" icon="proxy" title={t('sidebar.proxy-actif')} className="sb-proxy-pop" onClose={() => act.closeOverlay()}>
      <p className="sb-proxy-name">{t('sidebar.proxy-ce-profil', { name: proxy.name })}</p>
      {proxy.stopped && <p className="sb-proxy-scope">{t('sidebar.extension-arretee')}</p>}
      <p className="sb-proxy-scope">{t('sidebar.proxy-portee', { profile: profileLabel(snapshot.state.settings, profileId) })}</p>
      <div className="sb-proxy-buttons">
        <button
          type="button"
          className="lu lu-btn primary sb-proxy-stop"
          onClick={() => {
            act.closeOverlay()
            void act.dispatch({ type: 'extension/set-proxy-control', profileId, extensionId: proxy.id, allowed: false })
          }}
        >
          {t('sidebar.arreter-le-proxy')}
        </button>
        {proxy.loaded && (
          <button
            type="button"
            className="lu lu-btn secondary sb-proxy-extension"
            onClick={() => {
              act.closeOverlay()
              act.openOverlay({ panel: 'extensions', target: { view: 'detail', extensionId: proxy.id, profileId } })
            }}
          >
            {t('sidebar.ouvrir-l-extension')}
          </button>
        )}
      </div>
    </Popover>
  )
}
