// How « Enregistrer un relevé » ended, as said in the resource panel (the task manager has its own foot, planche TG01). The content of a live region, empty before.

import { t } from '@shared/i18n'
import { revealLabel, type PlatformId } from '@shared/platform'
import { Button } from './ui/controls'

export function ReportOutcome({ saved, platform, onReveal, onElsewhere }: { saved: boolean | null; platform: PlatformId; onReveal?: (() => void) | undefined; onElsewhere?: (() => void) | undefined }) {
  if (saved === null) return null
  return saved ? (
    <>
      <span>{t('resources.releve-enregistre')}</span>
      <Button variant="text" dataAction="resources-reveal-state" onClick={onReveal}>
        {revealLabel(platform)}
      </Button>
    </>
  ) : (
    <>
      <span>{t('resources.releve-impossible')}</span>
      <Button variant="text" dataAction="resources-save-elsewhere" onClick={onElsewhere}>
        {t('resources.releve-autre-dossier')}
      </Button>
    </>
  )
}
