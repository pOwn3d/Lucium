// What the « Privé » mode of the command bar draws: the button in the row of the genres and the strip that says the mode is on.

import { t } from '@shared/i18n'
import { PrivateGlyph } from './sidebar-icons'

/** `keys`: the keys that open the highlighted line in a private tab, as this system writes them. The foot says three reminders at most, so they are said here. */
export function PrivateModeButton({ on, onToggle, keys }: { on: boolean; onToggle: () => void; keys?: string }) {
  return (
    <button type="button" className="cb-private" aria-pressed={on} title={keys ? `${t('cmd.prive-aide')} (${keys})` : t('cmd.prive-aide')} onMouseDown={(e) => e.preventDefault()} onClick={onToggle}>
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
