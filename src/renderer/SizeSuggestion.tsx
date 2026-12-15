import { t } from '@shared/i18n'
import type { ScreenKind } from '@shared/panel-scale'
import { api } from './api'
import { useActionNotice } from './notice-hold'
import './suggestion.css'

/**
 * « Les panneaux vous semblent trop petits ? Régler… » (SPEC § 19.5): a notice at the bottom centre of the page area, in a small layer of its own
 * (shared/suggestion-layer.ts) so that the page stays usable around it. It stays as long as any notice with an action, waits while the pointer or the focus
 * is on it, and goes with its ✕. It never takes the focus: the person is working in the page.
 */
export function SizeSuggestion({ kind }: { kind: ScreenKind }) {
  const act = api()
  const close = (): void => act.closeOverlay()
  const notice = useActionNotice(kind, close)
  return (
    <div className="size-suggestion" role="status" {...notice.props}>
      <span className="size-suggestion-text">{t(kind === 'wide' ? 'panel-size.notice-petits' : 'panel-size.notice-grands')}</span>
      <button
        type="button"
        className="size-suggestion-action"
        onClick={() => {
          act.openOverlay({ panel: 'settings', pane: 'appearance', anchor: 'panelsize' })
        }}
      >
        {t('panel-size.regler')}
      </button>
      <button type="button" className="size-suggestion-close" aria-label={t('translate.close')} title={t('translate.close')} onClick={close}>
        <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="m2.5 2.5 7 7m0-7-7 7" />
        </svg>
      </button>
    </div>
  )
}
