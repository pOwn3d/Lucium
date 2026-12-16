// The two parts of the planches A10 and A11 that stand for functions Lucium does not have yet: the « Symboles » (the icons of Lucium, one colour) and the
// colour of a folder. Drawings only: nothing mounts them, and they keep nothing; the chosen value and what to do with it belong to who will.

import { t } from '@shared/i18n'
import { LETTER_COLORS } from '@shared/space-icon'
import { Icon } from './ui/Icon'
import './icon-picker.css'

export const PICKER_SYMBOLS = ['home', 'work-view', 'book', 'globe', 'code', 'star', 'bell', 'mail', 'folder', 'tag', 'palette', 'shield', 'calculator', 'bookmark', 'identity', 'video', 'mic', 'rss', 'library', 'key', 'sparkle', 'location', 'coin', 'bug'] as const

/** The first seven colours of a space, in the order of the planche. */
export const FOLDER_COLORS = LETTER_COLORS.slice(0, 7)

const COLOR_NAMES = [() => t('theme-colors.bleu'), () => t('theme-colors.corail'), () => t('theme-colors.orange'), () => t('theme-colors.vert'), () => t('theme-colors.lavande'), () => t('theme-colors.turquoise'), () => t('theme-colors.rose')]

export function SymbolGrid({ chosen, onChoose }: { chosen: string; onChoose: (name: string) => void }) {
  return (
    <div className="ip-grid ip-symbols" role="group" aria-label={t('icon-picker.symboles')}>
      {PICKER_SYMBOLS.map((name) => (
        // The name of the drawing is the name of the icon file: a label in the three languages is due with the function.
        <button key={name} type="button" aria-label={name} title={name} aria-pressed={chosen === name} onClick={() => onChoose(name)}>
          <Icon name={name} />
        </button>
      ))}
    </div>
  )
}

export function FolderColorSwatches({ chosen, onChoose }: { chosen: string; onChoose: (color: string) => void }) {
  return (
    <div className="ip-folder-color">
      <span>{t('icon-picker.couleur-du-dossier')}</span>
      <div className="ip-colors" role="group" aria-label={t('icon-picker.couleur-du-dossier')}>
        {FOLDER_COLORS.map((color, index) => (
          // The colour is the person's choice, as for the letters of a space: set inline.
          <button key={color} type="button" style={{ background: color }} aria-label={COLOR_NAMES[index]!()} title={COLOR_NAMES[index]!()} aria-pressed={chosen === color} onClick={() => onChoose(color)} />
        ))}
      </div>
    </div>
  )
}
