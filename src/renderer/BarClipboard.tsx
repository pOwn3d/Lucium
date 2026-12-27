import { t } from '@shared/i18n'
import type { BarClipNotice } from './bar-clipboard'
import { Icon } from './ui/Icon'

/** The sentence of a notice of the bar, as the live region says it; '' with none. */
export function barNoticeText(notice: BarClipNotice | null): string {
  if (notice === null) return ''
  return notice.kind === 'problem' || notice.kind === 'told' ? notice.message : notice.kind === 'copied' ? t('cmd.copie') : notice.kind === 'empty' ? t('cmd.presse-papiers-vide') : t('cmd.colle')
}

/**
 * « Coller et aller », at the right of the field: its accessible name is the words of its tooltip. It takes no focus from the field when clicked and
 * is not in the Tab order (Tab on the field is the next filter; the keyboard has the same command under « Actions »). The clipboard is read only when
 * it is clicked. The address of the page is copied with ⌘C, which the foot of the bar says.
 */
export function BarClipboardButtons({ notice, onPasteAndGo }: { notice: BarClipNotice | null; onPasteAndGo: () => void }) {
  const empty = notice?.kind === 'empty'
  const name = empty ? t('cmd.presse-papiers-vide') : t('cmd.coller-et-aller')
  return (
    <div className="cb-head-actions" role="group" aria-label={t('cmd.presse-papiers')}>
      <button type="button" tabIndex={-1} className="cb-head-btn cb-head-paste" aria-label={name} onMouseDown={(e) => e.preventDefault()} onClick={onPasteAndGo}>
        <Icon name="paste" />
        <span className={empty ? 'cb-tip show' : 'cb-tip'} aria-hidden="true">
          {name}
        </span>
      </button>
    </div>
  )
}

/**
 * What the bar says of what it just did (a page forgotten or put back, an address copied, a refusal), under the row of the filters. It is always in
 * the markup, so that a screen reader hears the change of its text; the sentence of a problem is shown, a confirmation is only said.
 */
export function BarNotice({ notice }: { notice: BarClipNotice | null }) {
  const said = barNoticeText(notice)
  return (
    <span className={`cb-clip-note ${notice?.kind === 'problem' ? 'problem' : ''}`} title={notice?.kind === 'problem' ? said : undefined} role="status" aria-live="polite" aria-atomic="true">
      {said}
    </span>
  )
}
