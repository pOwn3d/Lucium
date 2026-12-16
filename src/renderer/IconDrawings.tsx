// The two parts of the planches A10 and A11 the pickers add: the « Symboles » (the icons of Lucium, one colour) and the colour of a folder.

import { t } from '@shared/i18n'
import { FOLDER_COLORS, PICKER_SYMBOLS, type PickerSymbol } from '@shared/space-icon'
import { Icon } from './ui/Icon'
import './icon-picker.css'

export { FOLDER_COLORS, PICKER_SYMBOLS }

const SYMBOL_NAMES: Record<PickerSymbol, () => string> = {
  home: () => t('icon-picker.symbole-home'),
  'work-view': () => t('icon-picker.symbole-work-view'),
  book: () => t('icon-picker.symbole-book'),
  globe: () => t('icon-picker.symbole-globe'),
  code: () => t('icon-picker.symbole-code'),
  star: () => t('icon-picker.symbole-star'),
  bell: () => t('icon-picker.symbole-bell'),
  mail: () => t('icon-picker.symbole-mail'),
  folder: () => t('icon-picker.symbole-folder'),
  tag: () => t('icon-picker.symbole-tag'),
  palette: () => t('icon-picker.symbole-palette'),
  shield: () => t('icon-picker.symbole-shield'),
  calculator: () => t('icon-picker.symbole-calculator'),
  bookmark: () => t('icon-picker.symbole-bookmark'),
  identity: () => t('icon-picker.symbole-identity'),
  video: () => t('icon-picker.symbole-video'),
  mic: () => t('icon-picker.symbole-mic'),
  rss: () => t('icon-picker.symbole-rss'),
  library: () => t('icon-picker.symbole-library'),
  key: () => t('icon-picker.symbole-key'),
  sparkle: () => t('icon-picker.symbole-sparkle'),
  location: () => t('icon-picker.symbole-location'),
  coin: () => t('icon-picker.symbole-coin'),
  bug: () => t('icon-picker.symbole-bug'),
}

const COLOR_NAMES = [() => t('theme-colors.bleu'), () => t('theme-colors.corail'), () => t('theme-colors.orange'), () => t('theme-colors.vert'), () => t('theme-colors.lavande'), () => t('theme-colors.turquoise'), () => t('theme-colors.rose')]

export function SymbolGrid({ chosen, onChoose }: { chosen: string; onChoose: (name: PickerSymbol) => void }) {
  return (
    <div className="ip-grid ip-symbols" role="group" aria-label={t('icon-picker.symboles')}>
      {PICKER_SYMBOLS.map((name) => (
        <button key={name} type="button" aria-label={SYMBOL_NAMES[name]()} title={SYMBOL_NAMES[name]()} aria-pressed={chosen === name} onClick={() => onChoose(name)}>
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
