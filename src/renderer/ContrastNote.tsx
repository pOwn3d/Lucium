// The alert under the colour of a space, in the theme panel and in « Personnaliser l'espace »: the colour does not read, by how much, « Corriger »,
// and after it what was done, with « Annuler ». Saving a colour that does not read stays possible: the note warns, it does not block.

import { useState } from 'react'
import type { Scheme } from '@shared/design-tokens'
import { getLanguage, t } from '@shared/i18n'
import { luminance, type SpaceTheme } from '@shared/theme'
import { spaceReadability } from '@shared/theme-roles'
import { useSystemDark } from './system-dark'
import { Banner } from './ui/surfaces'
import './ui/ui.css'
import './contrast-note.css'

/** A ratio as it is said: one decimal, cut and not rounded, so that a colour flagged under 4.5 is never written « 4,5 ». */
export const ratioText = (ratio: number): string => new Intl.NumberFormat(getLanguage(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.floor(ratio * 10) / 10)

export function ContrastNote({ theme, onFix, warningClass }: { theme: SpaceTheme; onFix: (color: string, appearance: SpaceTheme['appearance']) => void; warningClass?: string }) {
  // The correction made from this note: what it was before, so that « Annuler » puts both back while nothing else has changed them.
  const [fixed, setFixed] = useState<{ from: string; to: string; was: SpaceTheme['appearance']; pin?: Scheme } | null>(null)
  const shown: Scheme = useSystemDark() ? 'dark' : 'light'
  const color = theme.baseColors[0]?.toLowerCase() ?? ''
  const reading = spaceReadability(theme, shown)

  // « Lisible » is said only while it is true: the appearance of the theme can change after the correction.
  if (fixed && fixed.to === color && theme.appearance === (fixed.pin ?? fixed.was) && reading.ok) {
    const ratio = ratioText(reading.ratio)
    const darker = luminance(fixed.to) < luminance(fixed.from)
    return (
      <Banner
        gravity="succes"
        className="contrast-note"
        role="status"
        actions={
          <button
            type="button"
            className="quiet"
            onClick={() => {
              setFixed(null)
              onFix(fixed.from, fixed.was)
            }}
          >
            {t('contrast-note.undo')}
          </button>
        }
      >
          {fixed.to === fixed.from ? (
            t(fixed.pin === 'dark' ? 'contrast-note.kept-dark' : 'contrast-note.kept-light', { ratio })
          ) : (
            <>
              {t(darker ? 'contrast-note.darkened' : 'contrast-note.lightened', { ratio })}
              {fixed.pin && ` ${t(fixed.pin === 'dark' ? 'contrast-note.pinned-dark' : 'contrast-note.pinned-light')}`}
            </>
          )}
      </Banner>
    )
  }

  if (reading.ok) return null
  const { fixed: better, pin } = reading
  const sentence = theme.appearance !== 'auto' ? 'contrast-note.low' : reading.failing.length > 1 ? 'contrast-note.low-both' : reading.failing[0] === 'dark' ? 'contrast-note.low-dark' : 'contrast-note.low-light'
  return (
    <Banner
      gravity="attention"
      className={warningClass ? `contrast-note ${warningClass}` : 'contrast-note'}
      role="status"
      actions={
        better !== null && (
          <button
            type="button"
            onClick={() => {
              setFixed({ from: color, to: better.toLowerCase(), was: theme.appearance, pin })
              onFix(better, pin ?? theme.appearance)
            }}
          >
            {t('contrast-note.fix')}
          </button>
        )
      }
    >
      {t(sentence, { ratio: ratioText(reading.ratio) })}
      {pin && ` ${t(pin === 'dark' ? 'contrast-note.pin-dark' : 'contrast-note.pin-light')}`}
    </Banner>
  )
}
