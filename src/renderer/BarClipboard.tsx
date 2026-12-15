import { t } from '@shared/i18n'
import type { BarClipNotice } from './bar-clipboard'

/** The sentence of a notice of the bar, as the live region says it; '' with none. */
export function barNoticeText(notice: BarClipNotice | null): string {
  if (notice === null) return ''
  return notice.kind === 'problem' || notice.kind === 'told' ? notice.message : notice.kind === 'copied' ? t('cmd.copie') : t('cmd.colle')
}

/**
 * What the bar says of what it just did (a page forgotten or put back, an address copied, a refusal), under the row of the filters. The buttons « Copier » and
 * « Coller » that used to stand here are gone (design handoff § 7: they are typed, or done with the keys of the field); the notice stays. It is always in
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
