// What the « Privé » mode of the command bar draws: the button in the row of the genres and the strip that says the mode is on.

import { t } from '@shared/i18n'
import { PrivateGlyph } from './sidebar-icons'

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
      <span>{t('cmd.prive')}</span>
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
        <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" aria-hidden="true">
          <path d="m2 2 8 8m0-8-8 8" />
        </svg>
      </button>
    </div>
  )
}
