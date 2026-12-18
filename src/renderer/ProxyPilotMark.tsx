// The mark of a window whose profile is routed by a VPN extension (shared/extension-proxy.ts), with the way to stop it. It stays as long as the
// proxy is set, whether or not the extension runs: the pages of the profile go through that proxy or nowhere. The person can fold the banner to an
// icon of the footer, which is there as long as the banner would be; a proxy that fails opens the banner again.

import type { ExtensionInfo } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { pilotShownName, routeOf } from '@shared/extension-proxy'
import { t } from '@shared/i18n'
import { proxyMarkIsDue, rememberProxyMark } from '@shared/proxy-mark-session'
import { messageDurationMs } from '@shared/message-queue'
import { useEffect, useState } from 'react'
import { ChevronDownGlyph, ShieldGlyph } from './sidebar-icons'

interface Of {
  settings: Pick<Settings, 'profiles'>
  profileId: string
  extensions: readonly ExtensionInfo[]
}

/** What the banner and its icon say of the proxy of a profile, or null when no extension routes it. */
function proxyOf({ settings, profileId, extensions }: Of) {
  const own = settings.profiles[profileId]
  const pilot = own?.proxyPilot
  const route = routeOf(pilot)
  if (!pilot || !route) return null
  const extension = extensions.find((each) => each.id === pilot.id && each.profileId === profileId)
  const key = extension?.enabled ? 'sidebar.proxy-name' : 'sidebar.proxy-name-extension-arretee'
  return { id: pilot.id, folded: own?.proxyMarkFolded === true, words: t(key, { name: pilotShownName(pilot.name, extension?.shortName) }), full: `${t(key, { name: pilot.name })} (${route.server})` }
}

// What this launch has already shown (not persisted: the next launch says it once more).
const shownThisLaunch = new Set<string>()

export function ProxyPilotMark({ onStop, onFold, ...of }: Of & { onStop: (extensionId: string) => void; onFold: () => void }) {
  const proxy = proxyOf(of)
  const extensionId = proxy && !proxy.folded ? proxy.id : null
  const key = extensionId ? `${of.profileId}\u0000${extensionId}` : null
  // Read at render: once the effect has remembered the banner, `showing` keeps it up until the clock ends.
  const due = extensionId ? proxyMarkIsDue(shownThisLaunch, of.profileId, extensionId) : false
  const [showing, setShowing] = useState<string | null>(null)
  const { profileId } = of
  useEffect(() => {
    if (!key || !extensionId || !due) return
    rememberProxyMark(shownThisLaunch, profileId, extensionId)
    setShowing(key)
    // Long enough for a message with an action, which « Stop » is. Read here, not at module level: at import no catalogue is loaded yet.
    const shownMs = messageDurationMs({ action: t('sidebar.arreter-le-proxy') })
    const timer = setTimeout(() => setShowing((now) => (now === key ? null : now)), shownMs)
    // The banner goes with its clock: once seen it must not come back with the proxy (the memory says it was shown), nor stay up without a clock.
    return () => {
      clearTimeout(timer)
      setShowing((now) => (now === key ? null : now))
    }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- only the identity of the banner starts (and must not restart) the clock
  }, [key])
  if (!proxy || proxy.folded || !(due || showing === key)) return null
  return (
    <div className="sb-proxy" role="status">
      <span className="sb-proxy-words" title={proxy.full}>
        {proxy.words}
      </span>
      <button type="button" className="sb-proxy-fold" aria-label={t('sidebar.reduire-le-bandeau-proxy')} title={t('sidebar.reduire-le-bandeau-proxy')} onClick={onFold}>
        <ChevronDownGlyph />
      </button>
      <button type="button" className="sb-proxy-stop" onClick={() => onStop(proxy.id)}>
        {t('sidebar.arreter-le-proxy')}
      </button>
    </div>
  )
}

/** The folded banner: an icon of the footer that names the proxy and opens the banner again. */
export function ProxyPilotChip({ onOpen, ...of }: Of & { onOpen: () => void }) {
  const proxy = proxyOf(of)
  if (!proxy || !proxy.folded) return null
  return (
    <button type="button" className="footer-side footer-proxy" data-tip={proxy.words} aria-label={`${proxy.full}. ${t('sidebar.ouvrir-le-bandeau-proxy')}`} onClick={onOpen}>
      <ShieldGlyph />
    </button>
  )
}
