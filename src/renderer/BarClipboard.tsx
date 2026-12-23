import { t } from '@shared/i18n'
import type { BarClipNotice } from './bar-clipboard'
import { Icon } from './ui/Icon'

/** The sentence of a notice of the bar, as the live region says it; '' with none. */
export function barNoticeText(notice: BarClipNotice | null): string {
  if (notice === null) return ''
  return notice.kind === 'problem' || notice.kind === 'told' ? notice.message : notice.kind === 'copied' ? t('cmd.copie') : notice.kind === 'empty' ? t('cmd.presse-papiers-vide') : t('cmd.colle')
}

/** One button of the head: its accessible name is the words of its tooltip, drawn above it. It takes no focus from the field when clicked, and is not in the Tab order (Tab on the field is the next filter; the keyboard has the same two commands under « Actions »). */
function HeadButton({ name, icon, className, forced, onClick }: { name: string; icon: string; className: string; forced?: boolean; onClick: () => void }) {
  return (
    <button type="button" tabIndex={-1} className={`cb-head-btn ${className}`} aria-label={name} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      <Icon name={icon} />
      <span className={forced ? 'cb-tip show' : 'cb-tip'} aria-hidden="true">
        {name}
      </span>
    </button>
  )
}

/**
 * « Copier l'adresse » and « Coller et aller », at the right of the field. The first is there only over a page (`onCopy`); the second is always there, and
 * the clipboard is read only when it is clicked.
 */
export function BarClipboardButtons({ notice, onCopy, onPasteAndGo }: { notice: BarClipNotice | null; onCopy: (() => void) | null; onPasteAndGo: () => void }) {
  const copied = notice?.kind === 'copied' && notice.button === true
  const empty = notice?.kind === 'empty'
  return (
    <div className="cb-head-actions" role="group" aria-label={t('cmd.presse-papiers')}>
      {onCopy && <HeadButton name={copied ? t('cmd.copie') : t('cmd.copier-l-adresse')} icon={copied ? 'check' : 'copy'} className={copied ? 'cb-head-copy done' : 'cb-head-copy'} onClick={onCopy} />}
      <HeadButton name={empty ? t('cmd.presse-papiers-vide') : t('cmd.coller-et-aller')} icon="paste" className="cb-head-paste" forced={empty} onClick={onPasteAndGo} />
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
