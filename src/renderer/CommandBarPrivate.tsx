// What the « Privé » mode of the command bar draws: the button in the row of the genres and the strip that says the mode is on.

import { t } from '@shared/i18n'
import { PrivateGlyph } from './sidebar-icons'
import { SizedIcon } from './ui/SizedIcon'

/**
 * `keys`: the keys that open the highlighted line in a private tab, as this system writes them. The foot says three reminders at most, so they are said here.
 * `tab`: the bar is over the address of a private tab. The button then only says so (pressed, and nothing to switch: a page typed there stays in that private tab).
 */
export function PrivateModeButton({ on, onToggle, keys, tab = false }: { on: boolean; onToggle: () => void; keys?: string; tab?: boolean }) {
  return (
    <button
      type="button"
      className="cb-private"
      aria-pressed={tab || on}
      aria-disabled={tab || undefined}
      title={tab ? t('cmd.prive-onglet') : keys ? `${t('cmd.prive-aide')} (${keys})` : t('cmd.prive-aide')}
      onMouseDown={(e) => e.preventDefault()}
      onClick={tab ? undefined : onToggle}
    >
      <PrivateGlyph size={14} />
      <span className="cb-private-label">{t('cmd.prive')}</span>
    </button>
  )
}

export function PrivateModeStrip({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="cb-strip cb-strip-private">
      <PrivateGlyph size={14} />
      <span>{t('toolbar.onglet-prive-rien-n-est-enregistre')}</span>
      <span className="cb-strip-spacer" />
      <button type="button" className="cb-strip-close" aria-label={t('cmd.prive-quitter')} title={t('cmd.prive-quitter')} onMouseDown={(e) => e.preventDefault()} onClick={onLeave}>
        <SizedIcon name="close" size={10} />
      </button>
    </div>
  )
}
