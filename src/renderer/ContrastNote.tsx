// The alert under the colour of a space, in the theme panel and in « Personnaliser l'espace »: the colour does not read, by how much, « Corriger »,
// and after it what was done, with « Annuler ». Saving a colour that does not read stays possible: the note warns, it does not block.

import { useState } from 'react'
import { getLanguage, t } from '@shared/i18n'
import { luminance, type SpaceTheme } from '@shared/theme'
import { spaceReadability } from '@shared/theme-roles'
import { SizedIcon } from './ui/SizedIcon'
import './ui/ui.css'
import './contrast-note.css'

/** A ratio as it is said: one decimal, cut and not rounded, so that a colour flagged under 4.5 is never written « 4,5 ». */
export const ratioText = (ratio: number): string => new Intl.NumberFormat(getLanguage(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.floor(ratio * 10) / 10)

export function ContrastNote({ theme, onColor }: { theme: SpaceTheme; onColor: (hex: string) => void }) {
  // The correction made from this note: what it was before, so that « Annuler » puts it back while nothing else has changed the colour.
  const [fixed, setFixed] = useState<{ from: string; to: string } | null>(null)
  const color = theme.baseColors[0]?.toLowerCase() ?? ''
  const reading = spaceReadability(theme)

  // « Lisible » is said only while it is true: the appearance of the theme can change after the correction.
  if (fixed && fixed.to === color && reading.ok) {
    const darker = luminance(fixed.to) < luminance(fixed.from)
    return (
      <p className="contrast-note lu-banner succes" role="status">
        <SizedIcon name="check" size={14} />
        <span>{t(darker ? 'contrast-note.darkened' : 'contrast-note.lightened', { ratio: ratioText(reading.ratio) })}</span>
        <button
          type="button"
          className="contrast-note-button"
          onClick={() => {
            setFixed(null)
            onColor(fixed.from)
          }}
        >
          {t('contrast-note.undo')}
        </button>
      </p>
    )
  }

  if (reading.ok) return null
  const { fixed: better } = reading
  const sentence = theme.appearance !== 'auto' ? 'contrast-note.low' : reading.failing.length > 1 ? 'contrast-note.low-both' : reading.failing[0] === 'dark' ? 'contrast-note.low-dark' : 'contrast-note.low-light'
  return (
    <p className="contrast-note lu-banner attention" role="status">
      <SizedIcon name="warning" size={14} />
      <span>{t(sentence, { ratio: ratioText(reading.ratio) })}</span>
      {better !== null && (
        <button
          type="button"
          className="contrast-note-button"
          onClick={() => {
            setFixed({ from: color, to: better })
            onColor(better)
          }}
        >
          {t('contrast-note.fix')}
        </button>
      )}
    </p>
  )
}
