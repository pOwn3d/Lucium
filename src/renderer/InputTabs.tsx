// « Clavier » and « Souris et gestes », the two tabs at the head of the subpage of the shortcuts and of the one of the gestures: each is a place of its
// own (`#keyboard/shortcuts`, `#keyboard/gestureshapes`), so that the links that lead there keep working.

import type { ReactNode } from 'react'
import { t } from '@shared/i18n'
import { Segmented } from './ui/controls'

export function InputTabs({ current, children }: { current: 'shortcuts' | 'gestureshapes'; children?: ReactNode }) {
  return (
    <div className="input-tabs">
      <Segmented<'shortcuts' | 'gestureshapes'>
        label={t('settings.clavier-ou-souris')}
        value={current}
        options={[
          { value: 'shortcuts', label: t('settings.onglet-clavier') },
          { value: 'gestureshapes', label: t('settings.onglet-souris') }
        ]}
        onChange={(next) => void (location.hash = `keyboard/${next}`)}
      />
      {children}
    </div>
  )
}
