// The mark of a window whose profile is routed by a VPN extension (shared/extension-proxy.ts), with the way to stop it. It stays as long as the
// proxy is set, whether or not the extension runs: the pages of the profile go through that proxy or nowhere.

import type { ExtensionInfo } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { routeOf } from '@shared/extension-proxy'
import { t } from '@shared/i18n'

export function ProxyPilotMark({ settings, profileId, extensions, onStop }: { settings: Pick<Settings, 'profiles'>; profileId: string; extensions: readonly ExtensionInfo[]; onStop: (extensionId: string) => void }) {
  const pilot = settings.profiles[profileId]?.proxyPilot
  const route = routeOf(pilot)
  if (!pilot || !route) return null
  const running = extensions.some((extension) => extension.id === pilot.id && extension.profileId === profileId && extension.enabled)
  const words = t(running ? 'sidebar.proxy-name' : 'sidebar.proxy-name-extension-arretee', { name: pilot.name })
  return (
    <div className="sb-proxy" role="status">
      <span className="sb-proxy-words" title={`${words} (${route.server})`}>
        {words}
      </span>
      <button type="button" className="sb-proxy-stop" onClick={() => onStop(pilot.id)}>
        {t('sidebar.arreter-le-proxy')}
      </button>
    </div>
  )
}
